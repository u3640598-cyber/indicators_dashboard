"""Scheduled public-source report agent.

Fixed public sources only (no paid/licensed research API is bypassed):
  * FactSet Earnings Insight weekly PDF (official public PDF path)
  * BlackRock Investment Institute weekly commentary (official page -> PDF)
  * Apollo Chief Economist / The Daily Spark (official listing -> latest article)
  * Morgan Stanley Wealth Management GIC Weekly (official stable gic-weekly.pdf)
  * Bank of America Private Bank CIO Capital Market Outlook (official weekly page -> PDF)
  * J.P. Morgan Asset Management The Weekly Brief (official EMEA weekly PDF)
  * Goldman Sachs Asset Management Weekly Market Monitor (official page -> PDF)
  * Nomura International Wealth Management Vantage Point Weekly Investment Guide
  * Brookfield Investment Outlook (official page -> PDF; skipped when it is
    already bundled unchanged in the demo report library)

The script is deterministic and needs no API key. It is run by GitHub Actions
and writes JSON / PDFs that GitHub Pages serves to every visitor.
"""

from __future__ import annotations

import hashlib
import html
import json
import re
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

try:
    import pymupdf as fitz
except ImportError:  # older local environments expose the same API as fitz
    import fitz


ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
PUBLIC_DIR = ROOT / "frontend" / "public"
AUTO_PUBLIC_DIR = PUBLIC_DIR / "auto-reports"
DATA_REACH_PUBLIC_DIR = PUBLIC_DIR / "data-reach"
AUTO_REPORTS_FILE = DATA_DIR / "public_reports.json"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/pdf,*/*",
}

FACTSET_BASE = "https://advantage.factset.com/hubfs/Website/Resources%20Section/Research%20Desk/Earnings%20Insight/"
FACTSET_PAGE = "https://insight.factset.com/topic/earnings"
BLACKROCK_PAGE = "https://www.blackrock.com/corporate/insights/blackrock-investment-institute/global-weekly-commentary"
APOLLO_LISTING = "https://www.apollo.com/wealth/insights-news/insights/daily-spark"
BROOKFIELD_PAGE = "https://www.brookfield.com/2027-investment-outlook"
MS_GIC_PDF = "https://www.morganstanley.com/pub/content/dam/mscampaign/wealth-management/wmir-assets/gic-weekly.pdf"
BOFA_MARKET_UPDATES = "https://www.privatebank.bankofamerica.com/articles/market-update.html"
BOFA_ORIGIN = "https://www.privatebank.bankofamerica.com"
JPM_WEEKLY_BRIEF_PDF = "https://am.jpmorgan.com/content/dam/jpm-am-aem/emea/regional/en/insights/market-insights/the-weekly-brief/mi-weekly-market-brief-en.pdf"
JPM_WEEKLY_BRIEF_PAGE = "https://am.jpmorgan.com/wr/en/asset-management/institutional/insights/market-insights/market-updates/the-weekly-brief/"
GS_MARKET_MONITOR_PAGE = "https://am.gs.com/en-hk/advisors/insights/article/market-monitor-weekly"
NOMURA_WIT_BASE = "https://www.nomuranow.com/portal/site/nnextranet/en/IWM/resources/files/cio-corner/Weekly-Investment-Themes/"

AUTO_LIMITS = {"BlackRock": 3, "Apollo": 2, "Brookfield": 1, "MS": 2, "BofA": 2, "JPM": 2, "GS": 2, "Nomura": 2}


def get(url: str, timeout: int = 40) -> requests.Response:
    response = requests.get(url, headers=HEADERS, timeout=timeout)
    response.raise_for_status()
    return response


def clean_space(value: str) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


def pdf_text_from_bytes(payload: bytes, max_pages: int = 3) -> tuple[list[str], int]:
    document = fitz.open(stream=payload, filetype="pdf")
    try:
        pages = [document[index].get_text() for index in range(min(max_pages, len(document)))]
        return pages, len(document)
    finally:
        document.close()


def pdf_metadata_date(payload: bytes) -> str | None:
    document = fitz.open(stream=payload, filetype="pdf")
    try:
        created = str((document.metadata or {}).get("creationDate") or "")
        match = re.search(r"D:(\d{4})(\d{2})(\d{2})", created)
        return f"{match.group(1)}-{match.group(2)}-{match.group(3)}" if match else None
    finally:
        document.close()


def parse_month_date(value: str) -> str | None:
    value = clean_space(value)
    for fmt in ("%B %d, %Y", "%b %d, %Y"):
        try:
            return datetime.strptime(value, fmt).date().isoformat()
        except ValueError:
            continue
    return None


def title_case_slug(slug: str) -> str:
    small = {"a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "nor", "of", "on", "or", "the", "to", "with", "vs"}
    special = {"ai": "AI", "us": "US", "uk": "UK", "eu": "EU", "etf": "ETF", "esg": "ESG", "ipo": "IPO", "gdp": "GDP", "fed": "Fed", "ceo": "CEO", "cfo": "CFO", "cpi": "CPI", "pce": "PCE", "ecb": "ECB", "boj": "BoJ"}
    words = [word for word in re.split(r"\s+", slug) if word]
    result = []
    for index, word in enumerate(words):
        lower = word.lower()
        if lower in special:
            result.append(special[lower])
        elif 0 < index < len(words) - 1 and lower in small:
            result.append(lower)
        else:
            result.append(word[:1].upper() + word[1:])
    return " ".join(result)


def load_json(path: Path, default: dict) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def save_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def sha256_bytes(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def cleanup_auto_pdfs(referenced: set[str]) -> None:
    AUTO_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    for path in AUTO_PUBLIC_DIR.glob("*.pdf"):
        if path.name not in referenced:
            path.unlink(missing_ok=True)


def recent_fridays(count: int = 12) -> list[date]:
    today = datetime.now(timezone.utc).date()
    last_friday = today - timedelta(days=(today.weekday() - 4) % 7)
    return [last_friday - timedelta(weeks=index) for index in range(count)]


def parse_factset_insight(payload: bytes, day: date, filename: str) -> dict | None:
    pages, page_count = pdf_text_from_bytes(payload, max_pages=2)
    if not pages:
        return None
    first = clean_space(pages[0])
    after = first.split("Key Metrics", 1)[1] if "Key Metrics" in first else first
    after = after.split("To receive this report", 1)[0]
    bullets = [clean_space(part).lstrip("• ") for part in after.split("•") if len(clean_space(part)) > 25]
    quarter_match = re.search(r"For\s+(Q[1-4])\s+(20\d{2})", first)
    quarter_short = quarter_match.group(1) if quarter_match else "Q?"
    quarter_full = f"{quarter_match.group(1)} {quarter_match.group(2)}" if quarter_match else "quarter"
    eps_match = re.search(r"earnings growth rate for the S\s*&\s*P 500 is\s+([\d.]+)%", first)
    eps = eps_match.group(1) if eps_match else None
    pe_match = re.search(r"forward 12-month P/E ratio for the S&P 500 is\s+([\d.]+)", first)
    pe = pe_match.group(1) if pe_match else None
    beat_match = re.search(r"([\d.]+)% of S&P 500 companies have reported a positive EPS surprise", first)
    reported_match = re.search(r"with\s+([\d.]+)% of S&P 500 companies reporting actual results", first)
    tags = ["FactSet", quarter_short]
    if eps:
        tags.append(f"EPS+{eps}%")
    if pe:
        tags.append(f"P/E {pe}x")
    if len(tags) < 4:
        tags.append("Earnings Insight")
    core = f"FactSet Earnings Insight（{day.isoformat()}）：" + " ".join(bullets[:2] if bullets else [f"{quarter_full} S&P 500 earnings update."])
    points = bullets[:5] if bullets else [core]
    metrics = []
    if eps:
        metrics.append({"label": f"{quarter_short} EPS 增速", "value": f"+{eps}%"})
    if pe:
        metrics.append({"label": "远期 P/E", "value": f"{pe}x"})
    if beat_match:
        metrics.append({"label": "EPS 超预期比例", "value": f"{beat_match.group(1)}%"})
    if reported_match:
        metrics.append({"label": "已公布比例", "value": f"{reported_match.group(1)}%"})
    if len(metrics) < 4:
        metrics.append({"label": "报告页数", "value": f"{page_count} 页"})
    return {
        "id": f"factset-earnings-insight-{day.isoformat()}",
        "provider": "FactSet",
        "title": "Earnings Insight",
        "publishedDate": day.isoformat(),
        "pages": page_count,
        "quarter": quarter_full,
        "reportType": "Earnings Insight",
        "fileName": filename,
        "publicFile": f"data-reach/factset-earnings-insight-{day.isoformat()}.pdf",
        "tags": tags[:4],
        "summary": {"coreView": core, "points": points, "customIndices": []},
        "keyMetrics": metrics[:4],
        "source": "auto-agent",
    }


def update_factset(bundle: dict) -> tuple[bool, str]:
    reports = list(bundle.get("reports", []))
    latest_existing = max((report.get("publishedDate", "") for report in reports), default="")
    chosen: tuple[date, bytes, str] | None = None
    for day in recent_fridays(12):
        filename = f"EarningsInsight_{day.strftime('%m%d%y')}.pdf"
        url = FACTSET_BASE + filename
        try:
            response = get(url, timeout=30)
        except requests.RequestException:
            continue
        content_type = response.headers.get("content-type", "")
        if "pdf" in content_type.lower() and response.content.startswith(b"%PDF-"):
            chosen = (day, response.content, filename)
            break
    if chosen is None:
        return False, "FactSet: no official public PDF found in recent Fridays"
    day, payload, filename = chosen
    if day.isoformat() <= latest_existing:
        return False, f"FactSet: already latest ({latest_existing})"
    parsed = parse_factset_insight(payload, day, filename)
    if not parsed:
        return False, "FactSet: latest PDF could not be parsed"
    DATA_REACH_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    destination = DATA_REACH_PUBLIC_DIR / f"factset-earnings-insight-{day.isoformat()}.pdf"
    destination.write_bytes(payload)
    reports.append(parsed)
    # Keep every curated entry and at most eight auto-agent entries.
    auto_reports = [report for report in reports if report.get("source") == "auto-agent"]
    auto_reports.sort(key=lambda report: report.get("publishedDate", ""), reverse=True)
    keep_auto = {report["id"] for report in auto_reports[:8]}
    for report in auto_reports[8:]:
        old_path = DATA_REACH_PUBLIC_DIR / Path(report["publicFile"]).name
        old_path.unlink(missing_ok=True)
    reports = [report for report in reports if report.get("source") != "auto-agent" or report["id"] in keep_auto]
    bundle["reports"] = reports
    bundle.setdefault("meta", {})["count"] = len(reports)
    bundle["meta"]["updatedAt"] = max(latest_existing, day.isoformat())
    save_json(DATA_DIR / "data_reach_spx.json", bundle)
    return True, f"FactSet: added Earnings Insight {day.isoformat()} ({len(reports)} total in Data Reach)"


def update_blackrock(public_bundle: dict) -> tuple[bool, str]:
    page = get(BLACKROCK_PAGE).text
    match = re.search(r"""href=["']([^"']*weekly-investment-commentary[^"']*\.pdf[^"']*)["']""", html.unescape(page), re.I)
    if not match:
        return False, "BlackRock: no latest weekly commentary PDF link found"
    pdf_url = urljoin(BLACKROCK_PAGE, match.group(1))
    if "/gls-download/literature/" in pdf_url:
        pdf_url = pdf_url.replace("/gls-download/literature/", "/us/individual/literature/")
    filename = pdf_url.split("/")[-1].split("?")[0]
    filename_match = re.search(r"weekly-investment-commentary-[a-z]{2}-[a-z]{2}-(\d{4})(\d{2})(\d{2})-(.+)\.pdf", filename, re.I)
    if not filename_match:
        return False, "BlackRock: cannot parse weekly PDF filename"
    date_text = f"{filename_match.group(1)}-{filename_match.group(2)}-{filename_match.group(3)}"
    report_id = f"auto-blackrock-weekly-{date_text}"
    reports = list(public_bundle.get("reports", []))
    if any(report.get("id") == report_id for report in reports):
        return False, f"BlackRock: already have weekly {date_text}"
    response = get(pdf_url, timeout=60)
    if not response.content.startswith(b"%PDF-"):
        return False, "BlackRock: official PDF endpoint returned non-PDF"
    pages, page_count = pdf_text_from_bytes(response.content, max_pages=3)
    AUTO_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    local_name = f"blackrock-weekly-{date_text}.pdf"
    (AUTO_PUBLIC_DIR / local_name).write_bytes(response.content)
    title = title_case_slug(filename_match.group(4).replace("-", " "))
    text = "\n".join(pages)
    if "BlackRock" not in text:
        text = "BlackRock Investment Institute — Weekly Commentary\n" + text
    reports.append({
        "id": report_id,
        "institution": "BlackRock",
        "title": title,
        "publishedDate": date_text,
        "pages": page_count,
        "reportType": "Weekly Commentary",
        "fileName": filename,
        "publicPdf": f"auto-reports/{local_name}",
        "sourceUrl": BLACKROCK_PAGE,
        "side": "Buyside",
        "department": "BlackRock Investment Institute · Weekly Commentary",
        "text": text[:14000],
        "source": "auto-agent",
    })
    public_bundle["reports"] = cap_auto_reports(reports, AUTO_LIMITS)
    return True, f"BlackRock: added weekly commentary {date_text}"


def cap_auto_reports(reports: list[dict], limits: dict[str, int]) -> list[dict]:
    kept: list[dict] = []
    counts: dict[str, int] = {}
    for report in sorted(reports, key=lambda item: item.get("publishedDate", ""), reverse=True):
        institution = report.get("institution", "")
        if report.get("source") == "auto-agent" and counts.get(institution, 0) >= limits.get(institution, 3):
            continue
        if report.get("source") == "auto-agent":
            counts[institution] = counts.get(institution, 0) + 1
        kept.append(report)
    return kept


def parse_apollo_date(value: str) -> str | None:
    value = clean_space(value)
    for fmt in ("%B %d, %Y", "%b %d, %Y"):
        try:
            return datetime.strptime(value, fmt).date().isoformat()
        except ValueError:
            continue
    match = re.search(r"(\d{4}-\d{2}-\d{2})", value)
    return match.group(1) if match else None


def update_apollo(public_bundle: dict) -> tuple[bool, str]:
    listing_html = get(APOLLO_LISTING).text
    soup = BeautifulSoup(listing_html, "html.parser")
    links: list[tuple[str, str]] = []
    seen: set[str] = set()
    for anchor in soup.find_all("a", href=True):
        href = urljoin(APOLLO_LISTING, anchor["href"])
        title = clean_space(anchor.get_text(" ", strip=True))
        if "/wealth/insights-news/insights/daily-spark/" not in href:
            continue
        if "subscription" in href.lower() or href.rstrip("/") == APOLLO_LISTING:
            continue
        if len(title) < 12 or href in seen:
            continue
        seen.add(href)
        links.append((title, href))
    if not links:
        return False, "Apollo: no Daily Spark articles found"
    reports = list(public_bundle.get("reports", []))
    existing_ids = {report.get("id") for report in reports}
    added = 0
    for _, href in links[:2]:
        article_html = get(href).text
        article = BeautifulSoup(article_html, "html.parser")
        title_node = article.select_one("h1") or article.select_one(".blog-detail-info-title") or article.select_one("title")
        title = clean_space(title_node.get_text(" ", strip=True)) if title_node else ""
        title = re.sub(r"\s*\|\s*The Daily Spark\s*$", "", title, flags=re.I)
        date_node = article.select_one(".blog-detail-info-date")
        date_text = parse_apollo_date(date_node.get_text(" ", strip=True)) if date_node else None
        if not date_text:
            ld = article.find("script", type="application/ld+json")
            if ld:
                match = re.search(r'"datePublished"\s*:\s*"([^"]+)"', ld.string or "")
                date_text = match.group(1)[:10] if match else None
        if not date_text:
            date_text = datetime.now(timezone.utc).date().isoformat()
        report_id = f"auto-apollo-daily-spark-{date_text}"
        if report_id in existing_ids:
            continue
        fragments = article.select(".blog-detail-content-fragments p, .blog-detail-content-fragments li")
        body = "\n".join(clean_space(node.get_text(" ", strip=True)) for node in fragments if len(clean_space(node.get_text(" ", strip=True))) > 20)
        if not body:
            description = article.find("meta", attrs={"name": "description"})
            body = clean_space(description.get("content", "")) if description else ""
        if not body:
            body = clean_space((article.find("meta", attrs={"property": "og:description"}) or {}).get("content", ""))
        text = f"{title}\n{date_text}\n{body}\nSource: Apollo Chief Economist / The Daily Spark (Apollo Global Management)\n{table_and_note(article)}"
        reports.append({
            "id": report_id,
            "institution": "Apollo",
            "title": title or "The Daily Spark",
            "publishedDate": date_text,
            "pages": None,
            "reportType": "Macro Commentary",
            "fileName": None,
            "publicPdf": None,
            "sourceUrl": href,
            "side": "Buyside",
            "department": "Apollo Global Management · Chief Economist / The Daily Spark",
            "text": text[:12000],
            "source": "auto-agent",
        })
        existing_ids.add(report_id)
        added += 1
    if added == 0:
        return False, "Apollo: already latest Daily Spark"
    public_bundle["reports"] = cap_auto_reports(reports, AUTO_LIMITS)
    return True, f"Apollo: added {added} latest Daily Spark article(s)"


def table_and_note(article: BeautifulSoup) -> str:
    captions = article.select(".blog-detail-content-image-carousel figcaption, .blog-detail-content-image-carousel .caption")
    notes = [clean_space(node.get_text(" ", strip=True)) for node in captions if len(clean_space(node.get_text(" ", strip=True))) > 20]
    return "\n".join(notes)[:1200]


def update_brookfield(public_bundle: dict) -> tuple[bool, str]:
    page = get(BROOKFIELD_PAGE).text
    match = re.search(r"""href=["']([^"']+\.pdf[^"']*)["']""", html.unescape(page), re.I)
    if not match:
        return False, "Brookfield: no official outlook PDF link found"
    pdf_url = urljoin(BROOKFIELD_PAGE, match.group(1))
    response = get(pdf_url, timeout=90)
    if not response.content.startswith(b"%PDF-"):
        return False, "Brookfield: official PDF endpoint returned non-PDF"
    digest = sha256_bytes(response.content)
    bundled = PUBLIC_DIR / "reports" / "brookfield-2027-outlook.pdf"
    if bundled.exists() and sha256_bytes(bundled.read_bytes()) == digest:
        return False, "Brookfield: official outlook unchanged (already bundled in demo reports)"
    existing = next((report for report in public_bundle.get("reports", []) if report.get("id") == "auto-brookfield-investment-outlook"), None)
    if existing and existing.get("sha256") == digest:
        return False, "Brookfield: official outlook unchanged"
    pages, page_count = pdf_text_from_bytes(response.content, max_pages=3)
    AUTO_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    local_name = "brookfield-investment-outlook.pdf"
    (AUTO_PUBLIC_DIR / local_name).write_bytes(response.content)
    text = "\n".join(pages)
    if "Brookfield" not in text:
        text = "Brookfield Investment Outlook\n" + text
    reports = [report for report in public_bundle.get("reports", []) if report.get("id") != "auto-brookfield-investment-outlook"]
    reports.append({
        "id": "auto-brookfield-investment-outlook",
        "institution": "Brookfield",
        "title": "2027 Investment Outlook",
        "publishedDate": datetime.now(timezone.utc).date().isoformat(),
        "pages": page_count,
        "reportType": "Investment Outlook",
        "fileName": "Brookfield_Investment_Outlook.pdf",
        "publicPdf": f"auto-reports/{local_name}",
        "sourceUrl": BROOKFIELD_PAGE,
        "side": "Buyside",
        "department": "Brookfield Asset Management · Investment Strategy",
        "text": text[:14000],
        "sha256": digest,
        "source": "auto-agent",
    })
    public_bundle["reports"] = cap_auto_reports(reports, AUTO_LIMITS)
    return True, f"Brookfield: added updated official outlook ({len(response.content)} bytes)"


def update_ms_gic(public_bundle: dict) -> tuple[bool, str]:
    response = get(MS_GIC_PDF, timeout=60)
    if not response.content.startswith(b"%PDF-"):
        return False, "MS GIC Weekly: official PDF endpoint returned non-PDF"
    pages, page_count = pdf_text_from_bytes(response.content, max_pages=3)
    first_flat = clean_space(pages[0] if pages else "")
    date_match = re.search(r"Global Investment Committee\s*\|\s*((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+20\d\d)", first_flat)
    date_text = parse_month_date(date_match.group(1)) if date_match else pdf_metadata_date(response.content)
    if not date_text:
        return False, "MS GIC Weekly: cannot determine issue date"
    report_id = f"auto-ms-gic-weekly-{date_text}"
    reports = list(public_bundle.get("reports", []))
    if any(report.get("id") == report_id for report in reports):
        return False, f"MS GIC Weekly: already have {date_text}"
    local_name = f"morgan-stanley-gic-weekly-{date_text}.pdf"
    AUTO_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    (AUTO_PUBLIC_DIR / local_name).write_bytes(response.content)
    text = "\n".join(pages)
    if "Morgan Stanley" not in text:
        text = "Morgan Stanley Wealth Management — Global Investment Committee\n" + text
    reports.append({
        "id": report_id,
        "institution": "MS",
        "title": "The GIC Weekly",
        "publishedDate": date_text,
        "pages": page_count,
        "reportType": "Weekly Commentary",
        "fileName": local_name,
        "publicPdf": f"auto-reports/{local_name}",
        "sourceUrl": MS_GIC_PDF,
        "side": "Sellside",
        "department": "Morgan Stanley Wealth Management · Global Investment Committee (GIC Weekly)",
        "text": text[:14000],
        "source": "auto-agent",
    })
    public_bundle["reports"] = cap_auto_reports(reports, AUTO_LIMITS)
    return True, f"MS: added GIC Weekly {date_text}"


def update_bofa_cmo(public_bundle: dict) -> tuple[bool, str]:
    listing = BeautifulSoup(get(BOFA_MARKET_UPDATES).text, "html.parser")
    hrefs: list[str] = []
    for anchor in listing.find_all("a", href=True):
        href = urljoin(BOFA_MARKET_UPDATES, anchor["href"])
        if "capital-market-outlook" in href.lower() and href not in hrefs:
            hrefs.append(href)
    reports = list(public_bundle.get("reports", []))
    existing_ids = {report.get("id") for report in reports}
    for href in hrefs[:4]:
        try:
            article_response = get(href, timeout=40)
        except requests.RequestException:
            continue
        article = BeautifulSoup(article_response.text, "html.parser")
        description = article.find("meta", attrs={"name": "description"})
        date_text = parse_month_date(description.get("content", "")) if description else None
        pdf_anchor = next((node for node in article.find_all("a", href=True) if ".pdf" in node["href"].lower()), None)
        if pdf_anchor is None:
            continue
        pdf_url = urljoin(BOFA_ORIGIN, pdf_anchor["href"])
        pdf_response = get(pdf_url, timeout=60)
        if not pdf_response.content.startswith(b"%PDF-"):
            continue
        pages, page_count = pdf_text_from_bytes(pdf_response.content, max_pages=3)
        first_flat = clean_space(pages[0] if pages else "")
        if not date_text:
            match = re.search(r"((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+20\d\d)", first_flat)
            date_text = parse_month_date(match.group(1)) if match else pdf_metadata_date(pdf_response.content)
        if not date_text:
            continue
        report_id = f"auto-bofa-capital-market-outlook-{date_text}"
        if report_id in existing_ids:
            return False, f"BofA: already latest Capital Market Outlook ({date_text})"
        local_name = f"bofa-capital-market-outlook-{date_text}.pdf"
        AUTO_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
        (AUTO_PUBLIC_DIR / local_name).write_bytes(pdf_response.content)
        text = "\n".join(pages)
        if "Bank of America" not in text:
            text = "Bank of America Private Bank — Chief Investment Office\n" + text
        reports.append({
            "id": report_id,
            "institution": "BofA",
            "title": "Capital Market Outlook",
            "publishedDate": date_text,
            "pages": page_count,
            "reportType": "Weekly Commentary",
            "fileName": Path(pdf_url).name,
            "publicPdf": f"auto-reports/{local_name}",
            "sourceUrl": href,
            "side": "Sellside",
            "department": "Bank of America Private Bank · Chief Investment Office (Capital Market Outlook)",
            "text": text[:14000],
            "source": "auto-agent",
        })
        public_bundle["reports"] = cap_auto_reports(reports, AUTO_LIMITS)
        return True, f"BofA: added Capital Market Outlook {date_text}"
    return False, "BofA: no accessible Capital Market Outlook PDF found"


def update_jpm_weekly_brief(public_bundle: dict) -> tuple[bool, str]:
    response = get(JPM_WEEKLY_BRIEF_PDF, timeout=60)
    if not response.content.startswith(b"%PDF-"):
        return False, "JPM Weekly Brief: official PDF endpoint returned non-PDF"
    pages, page_count = pdf_text_from_bytes(response.content, max_pages=3)
    date_text = pdf_metadata_date(response.content) or datetime.now(timezone.utc).date().isoformat()
    report_id = f"auto-jpm-weekly-brief-{date_text}"
    reports = list(public_bundle.get("reports", []))
    if any(report.get("id") == report_id for report in reports):
        return False, f"JPM Weekly Brief: already have {date_text}"
    local_name = f"jpm-weekly-brief-{date_text}.pdf"
    AUTO_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    (AUTO_PUBLIC_DIR / local_name).write_bytes(response.content)
    text = "\n".join(pages)
    if "J.P. Morgan" not in text:
        text = "J.P. Morgan Asset Management — Market Insights\nThe Weekly Brief\n" + text
    reports.append({
        "id": report_id,
        "institution": "JPM",
        "title": "The Weekly Brief",
        "publishedDate": date_text,
        "pages": page_count,
        "reportType": "Weekly Commentary",
        "fileName": "mi-weekly-market-brief-en.pdf",
        "publicPdf": f"auto-reports/{local_name}",
        "sourceUrl": JPM_WEEKLY_BRIEF_PAGE,
        "side": "Buyside",
        "department": "J.P. Morgan Asset Management · Market Insights (The Weekly Brief)",
        "text": text[:14000],
        "source": "auto-agent",
    })
    public_bundle["reports"] = cap_auto_reports(reports, AUTO_LIMITS)
    return True, f"JPM: added The Weekly Brief {date_text}"


def update_goldman_gsam(public_bundle: dict) -> tuple[bool, str]:
    page = get(GS_MARKET_MONITOR_PAGE).text
    match = re.search(r"""(/cms-assets/[^"'\s<>]+market_monitor_[^"'\s<>]+\.pdf)""", page, re.I)
    if not match:
        return False, "GS Market Monitor: no latest PDF link found"
    pdf_url = urljoin("https://am.gs.com", html.unescape(match.group(1)))
    response = get(pdf_url, timeout=60)
    if not response.content.startswith(b"%PDF-"):
        return False, "GS Market Monitor: official PDF endpoint returned non-PDF"
    pages, page_count = pdf_text_from_bytes(response.content, max_pages=3)
    first_flat = clean_space(pages[0] if pages else "")
    date_match = re.search(r"WEEK ENDING\s+((?:JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)\s+\d{1,2},\s+20\d\d)", first_flat, re.I)
    date_text = parse_month_date(date_match.group(1).title()) if date_match else None
    if not date_text:
        filename_date = re.search(r"market_monitor_(\d{2})(\d{2})(\d{2})\.pdf", pdf_url, re.I)
        date_text = f"20{filename_date.group(3)}-{filename_date.group(1)}-{filename_date.group(2)}" if filename_date else pdf_metadata_date(response.content)
    if not date_text:
        return False, "GS Market Monitor: cannot determine issue date"
    report_id = f"auto-goldman-sachs-market-monitor-{date_text}"
    reports = list(public_bundle.get("reports", []))
    if any(report.get("id") == report_id for report in reports):
        return False, f"GS Market Monitor: already have {date_text}"
    local_name = f"goldman-sachs-market-monitor-{date_text}.pdf"
    AUTO_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    (AUTO_PUBLIC_DIR / local_name).write_bytes(response.content)
    text = "\n".join(pages)
    if "Goldman Sachs" not in text:
        text = "Goldman Sachs Asset Management — Market Monitor\n" + text
    reports.append({
        "id": report_id,
        "institution": "GS",
        "title": "Weekly Market Monitor",
        "publishedDate": date_text,
        "pages": page_count,
        "reportType": "Weekly Market Monitor",
        "fileName": Path(pdf_url).name,
        "publicPdf": f"auto-reports/{local_name}",
        "sourceUrl": GS_MARKET_MONITOR_PAGE,
        "side": "Buyside",
        "department": "Goldman Sachs Asset Management · Market Strategy (Weekly Market Monitor)",
        "text": text[:14000],
        "source": "auto-agent",
    })
    public_bundle["reports"] = cap_auto_reports(reports, AUTO_LIMITS)
    return True, f"GS: added Weekly Market Monitor {date_text}"


def update_nomura_vantage(public_bundle: dict) -> tuple[bool, str]:
    reports = list(public_bundle.get("reports", []))
    existing_ids = {report.get("id") for report in reports}
    today = datetime.now(timezone.utc).date()
    days_since_tuesday = (today.weekday() - 1) % 7
    latest_tuesday = today - timedelta(days=days_since_tuesday)
    for week in range(12):
        candidate = latest_tuesday - timedelta(weeks=week)
        date_text = candidate.isoformat()
        filename = f"WIT-{candidate.strftime('%b')}-{candidate.day}.pdf"
        url = f"{NOMURA_WIT_BASE}{date_text}/{filename}"
        try:
            response = get(url, timeout=35)
        except requests.RequestException:
            continue
        if not response.content.startswith(b"%PDF-"):
            continue
        report_id = f"auto-nomura-vantage-point-{date_text}"
        if report_id in existing_ids:
            return False, f"Nomura: already have Vantage Point {date_text}"
        pages, page_count = pdf_text_from_bytes(response.content, max_pages=3)
        first_flat = clean_space(pages[0] if pages else "")
        if "Vantage Point" not in first_flat and "Nomura" not in first_flat:
            continue
        local_name = f"nomura-vantage-point-{date_text}.pdf"
        AUTO_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
        (AUTO_PUBLIC_DIR / local_name).write_bytes(response.content)
        text = "\n".join(pages)
        if "Nomura" not in text:
            text = "Nomura International Wealth Management — CIO Corner\n" + text
        reports.append({
            "id": report_id,
            "institution": "Nomura",
            "title": "Vantage Point — Weekly Investment Guide",
            "publishedDate": date_text,
            "pages": page_count,
            "reportType": "Weekly Investment Guide",
            "fileName": filename,
            "publicPdf": f"auto-reports/{local_name}",
            "sourceUrl": url,
            "side": "Sellside",
            "department": "Nomura International Wealth Management · CIO Corner (Vantage Point Weekly Investment Guide)",
            "text": text[:14000],
            "source": "auto-agent",
        })
        public_bundle["reports"] = cap_auto_reports(reports, AUTO_LIMITS)
        return True, f"Nomura: added Vantage Point {date_text}"
    return False, "Nomura: no accessible Vantage Point PDF found in recent Tuesdays"


def main() -> int:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    AUTO_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    data_reach = load_json(DATA_DIR / "data_reach_spx.json", {"meta": {}, "reports": []})
    public_bundle = load_json(AUTO_REPORTS_FILE, {"meta": {}, "reports": []})
    public_bundle.setdefault("meta", {})
    public_bundle["meta"]["agentLabel"] = "GitHub Actions · 公开来源批量智能体（本地规则）"
    public_bundle["meta"]["description"] = "Fixed public sources refreshed by GitHub Actions; no paid research API is bypassed and no API key is stored in the browser."
    results: list[tuple[str, bool, str]] = []
    for name, updater in (
        ("FactSet", lambda: update_factset(data_reach)),
        ("BlackRock", lambda: update_blackrock(public_bundle)),
        ("Apollo", lambda: update_apollo(public_bundle)),
        ("MS", lambda: update_ms_gic(public_bundle)),
        ("BofA", lambda: update_bofa_cmo(public_bundle)),
        ("JPM", lambda: update_jpm_weekly_brief(public_bundle)),
        ("GS", lambda: update_goldman_gsam(public_bundle)),
        ("Nomura", lambda: update_nomura_vantage(public_bundle)),
        ("Brookfield", lambda: update_brookfield(public_bundle)),
    ):
        try:
            changed, message = updater()
            results.append((name, changed, message))
        except Exception as error:  # keep other public sources moving if one changes its page
            results.append((name, False, f"{name}: FAILED — {type(error).__name__}: {error}"))
    kept = cap_auto_reports(public_bundle.get("reports", []), AUTO_LIMITS)
    public_bundle["reports"] = kept
    public_bundle["meta"]["count"] = len(kept)
    if any(changed for _, changed, _ in results) or not public_bundle["meta"].get("updatedAt"):
        public_bundle["meta"]["updatedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    save_json(AUTO_REPORTS_FILE, public_bundle)
    referenced = {Path(report["publicPdf"]).name for report in kept if report.get("publicPdf")}
    cleanup_auto_pdfs(referenced)
    for name, changed, message in results:
        print(("[changed] " if changed else "[info] ") + message)
    print(f"public reports: {len(kept)} item(s); updated {public_bundle['meta']['updatedAt']}")
    return 0 if any(changed for _, changed, _ in results) or any("FAILED" not in message for _, _, message in results) else 1


if __name__ == "__main__":
    sys.exit(main())

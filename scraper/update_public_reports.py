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
  * First Trust Monday Morning Outlook (listing -> official PDF)
  * Wells Fargo Investment Institute Investment Strategy (weekly page -> PDF)
  * TD Economics Weekly Bottom Line (weekly page -> PDF)
  * Scotiabank Economics Global Week Ahead (listing -> article -> PDF)
  * Amundi Weekly Market Directions (official listing -> HTML article)
  * HSBC Asset Management Investment Weekly (HK listing -> HTML article)
  * Edward Jones Weekly Market Update / Weekly market wrap (rolling HTML page)
  * Charles Schwab Weekly Trader's Outlook (public research article; browser-like headers required)
  * Fidelity Viewpoints Market Sense weekly PDF (direct public PDF; recent Tuesdays scanned)
  * Interactive Brokers IBKR Campus Traders' Insight market insights (public HTML articles)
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
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Sec-Fetch-User": "?1",
    "Upgrade-Insecure-Requests": "1",
    "Sec-CH-UA": '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    "Sec-CH-UA-Mobile": "?0",
    "Sec-CH-UA-Platform": '"Windows"',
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
FIRST_TRUST_LIST = "https://www.ftportfolios.com/commentary/economic_research/mmo/all"
WELLS_FARGO_PAGE = "https://www.wellsfargoadvisors.com/research-analysis/strategy/weekly.htm"
WELLS_FARGO_ORIGIN = "https://www.wellsfargoadvisors.com"
TD_WEEKLY_PAGE = "https://economics.td.com/ca-weekly-bottom-line"
TD_ORIGIN = "https://economics.td.com"
SCOTIA_LIST = "https://www.scotiabank.com/ca/en/about/economics/economics-publications.global-week-ahead.html"
SCOTIA_ORIGIN = "https://www.scotiabank.com"
AMUNDI_WMD_LIST = "https://www.amundi.com/globaldistributor/topics/weekly-market-directions"
AMUNDI_ORIGIN = "https://www.amundi.com"
HSBC_AM_LIST = "https://www.assetmanagement.hsbc.com.hk/en/institutional-investor/news-and-insights"
HSBC_AM_ORIGIN = "https://www.assetmanagement.hsbc.com.hk"
EDWARD_JONES_PAGE = "https://www.edwardjones.com/us-en/market-news-insights/stock-market-news/stock-market-weekly-update"
SCHWAB_WEEKLY_PAGE = "https://www.schwab.com/learn/story/weekly-traders-outlook"
FIDELITY_MARKET_SENSE_BASE = "https://www.fidelity.com/bin-public/600_Fidelity_Com_English/documents/learning-center/{date}_Market-Sense-download.pdf"
IBKR_TRADERS_INSIGHT_LIST = "https://www.interactivebrokers.com/campus/traders-insight/"
IBKR_ORIGIN = "https://www.interactivebrokers.com"

AUTO_LIMITS = {
    "BlackRock": 3, "Apollo": 2, "Brookfield": 1, "MS": 2, "BofA": 2, "JPM": 2, "GS": 2, "Nomura": 2,
    "First Trust": 2, "Wells Fargo": 2, "TD": 2, "Scotiabank": 2, "Amundi": 2, "HSBC": 2, "Edward Jones": 2,
    "Schwab": 2, "Fidelity": 2, "IBKR": 2,
}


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


def meta_content(soup: BeautifulSoup, *names: str) -> str:
    for name in names:
        node = soup.find("meta", attrs={"property": name}) or soup.find("meta", attrs={"name": name})
        if node and node.get("content"):
            return clean_space(str(node.get("content")))
    return ""


def add_buyside_or_sellside_pdf_report(
    public_bundle: dict,
    *,
    institution: str,
    title: str,
    date_text: str,
    filename: str,
    pdf_url: str,
    source_url: str,
    side: str,
    department: str,
    report_type: str,
    max_pages: int = 3,
) -> tuple[bool, str]:
    report_id = f"auto-{institution.lower().replace(' ', '-')}-{filename.rsplit('.', 1)[0].rsplit('-', 1)[-1]}"
    # Use date for stable ids even if upstream filenames are not date-normalized.
    prefix = {
        "First Trust": "first-trust-monday-morning-outlook",
        "Wells Fargo": "wells-fargo-investment-strategy",
        "TD": "td-weekly-bottom-line",
        "Scotiabank": "scotiabank-global-week-ahead",
        "Fidelity": "fidelity-market-sense",
    }.get(institution, institution.lower().replace(" ", "-"))
    report_id = f"auto-{prefix}-{date_text}"
    reports = list(public_bundle.get("reports", []))
    if any(report.get("id") == report_id for report in reports):
        return False, f"{institution}: already have {title} ({date_text})"
    response = get(pdf_url, timeout=70)
    raw_bytes = response.content
    pdf_marker = raw_bytes.find(b"%PDF-")
    if pdf_marker > 0:
        # Some official Akamai endpoints return a multipart wrapper around the PDF.
        raw_bytes = raw_bytes[pdf_marker:]
    if not raw_bytes.startswith(b"%PDF-"):
        return False, f"{institution}: official PDF endpoint returned non-PDF"
    pages, page_count = pdf_text_from_bytes(raw_bytes, max_pages=max_pages)
    local_name = f"{prefix}-{date_text}.pdf"
    AUTO_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    (AUTO_PUBLIC_DIR / local_name).write_bytes(raw_bytes)
    text = "\n".join(pages)
    if institution not in text:
        text = f"{institution} — {title}\n" + text
    reports.append({
        "id": report_id,
        "institution": institution,
        "title": title,
        "publishedDate": date_text,
        "pages": page_count,
        "reportType": report_type,
        "fileName": Path(pdf_url).name,
        "publicPdf": f"auto-reports/{local_name}",
        "sourceUrl": source_url,
        "side": side,
        "department": department,
        "text": text[:16000],
        "source": "auto-agent",
    })
    public_bundle["reports"] = cap_auto_reports(reports, AUTO_LIMITS)
    return True, f"{institution}: added {title} {date_text}"


def update_first_trust(public_bundle: dict) -> tuple[bool, str]:
    soup = BeautifulSoup(get(FIRST_TRUST_LIST).text, "html.parser")
    candidates = []
    for anchor in soup.find_all("a", href=True):
        href = anchor["href"]
        match = re.search(r"/Commentary/EconomicResearch/(\d{4})/(\d{1,2})/(\d{1,2})/([^/?#]+)", href, re.I)
        if match:
            day = f"{match.group(1)}-{int(match.group(2)):02d}-{int(match.group(3)):02d}"
            candidates.append((day, clean_space(anchor.get_text(" ", strip=True)), urljoin("https://www.ftportfolios.com", href)))
    if not candidates:
        return False, "First Trust: no Monday Morning Outlook links found"
    day, title, article_url = max(candidates, key=lambda item: item[0])
    return add_buyside_or_sellside_pdf_report(
        public_bundle,
        institution="First Trust",
        title=title or "Monday Morning Outlook",
        date_text=day,
        filename="first-trust-mmo.pdf",
        pdf_url=article_url,
        source_url=article_url,
        side="Sellside",
        department="First Trust Advisors · Economic Research (Monday Morning Outlook)",
        report_type="Monday Morning Outlook",
    )


def update_wells_fargo(public_bundle: dict) -> tuple[bool, str]:
    page = get(WELLS_FARGO_PAGE).text
    match = re.search(r"""https?://[^"'\s<>]+/investment_strategy/[^"'\s<>]+\.pdf""", page, re.I)
    if not match:
        match = re.search(r"""["'](/[^"'\s<>]+/investment_strategy/[^"'\s<>]+\.pdf)["']""", page, re.I)
    if not match:
        return False, "Wells Fargo: no weekly Investment Strategy PDF link found"
    pdf_url = html.unescape(match.group(1) if match.lastindex else match.group(0))
    if pdf_url.startswith("/"):
        pdf_url = WELLS_FARGO_ORIGIN + pdf_url
    filename_match = re.search(r"globalinvestmentstrategy(\d{2})(\d{2})(\d{2})\.pdf", pdf_url, re.I)
    response = get(pdf_url, timeout=70)
    pages, _ = pdf_text_from_bytes(response.content, max_pages=2)
    flat = clean_space(" ".join(pages))
    date_match = re.search(r"((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+20\d\d)", flat)
    date_text = parse_month_date(date_match.group(1)) if date_match else (f"20{filename_match.group(3)}-{filename_match.group(1)}-{filename_match.group(2)}" if filename_match else pdf_metadata_date(response.content))
    if not date_text:
        return False, "Wells Fargo: cannot determine weekly issue date"
    return add_buyside_or_sellside_pdf_report(
        public_bundle,
        institution="Wells Fargo",
        title="Investment Strategy",
        date_text=date_text,
        filename="wells-fargo-investment-strategy.pdf",
        pdf_url=pdf_url,
        source_url=WELLS_FARGO_PAGE,
        side="Sellside",
        department="Wells Fargo Investment Institute · Global Investment Strategy",
        report_type="Investment Strategy",
    )


def update_td_economics(public_bundle: dict) -> tuple[bool, str]:
    page = get(TD_WEEKLY_PAGE).text
    match = re.search(r"""["'](?P<path>/domains/economics\.td\.com/documents/reports/bottom-line/BottomLine_(?P<date>\d{8})\.pdf)["']""", page, re.I)
    if not match:
        return False, "TD Economics: no Weekly Bottom Line PDF link found"
    raw_date = match.group("date")
    date_text = f"{raw_date[:4]}-{raw_date[4:6]}-{raw_date[6:8]}"
    pdf_url = TD_ORIGIN + match.group("path")
    return add_buyside_or_sellside_pdf_report(
        public_bundle,
        institution="TD",
        title="The Weekly Bottom Line",
        date_text=date_text,
        filename="td-weekly-bottom-line.pdf",
        pdf_url=pdf_url,
        source_url=TD_WEEKLY_PAGE,
        side="Sellside",
        department="TD Economics · The Weekly Bottom Line",
        report_type="Weekly Economic Commentary",
    )


def update_scotiabank(public_bundle: dict) -> tuple[bool, str]:
    soup = BeautifulSoup(get(SCOTIA_LIST).text, "html.parser")
    latest = None
    for anchor in soup.find_all("a", href=True):
        href = anchor["href"]
        if "post.other-publications.global-week-ahead" not in href.lower():
            continue
        title = clean_space(anchor.get_text(" ", strip=True))
        if len(title) > 10:
            latest = (title, urljoin(SCOTIA_ORIGIN, href))
            break
    if not latest:
        return False, "Scotiabank: no Global Week Ahead article found"
    title, article_url = latest
    article_html = get(article_url).text
    pdf_match = re.search(r"""(?:https?://[^"'\s<>]+|/[^"'\s<>]+)/globalweekahead(\d{8})\.pdf""", article_html, re.I)
    if not pdf_match:
        return False, "Scotiabank: no Global Week Ahead PDF link found"
    pdf_url = urljoin(SCOTIA_ORIGIN, pdf_match.group(0))
    raw_date = pdf_match.group(1)
    date_text = f"{raw_date[:4]}-{raw_date[4:6]}-{raw_date[6:8]}"
    return add_buyside_or_sellside_pdf_report(
        public_bundle,
        institution="Scotiabank",
        title=title,
        date_text=date_text,
        filename="scotiabank-global-week-ahead.pdf",
        pdf_url=pdf_url,
        source_url=article_url,
        side="Sellside",
        department="Scotiabank Economics · Global Week Ahead",
        report_type="Global Week Ahead",
    )


def add_text_article_report(
    public_bundle: dict,
    *,
    institution: str,
    title: str,
    date_text: str,
    source_url: str,
    side: str,
    department: str,
    report_type: str,
    text: str,
    prefix: str,
    max_len: int = 14000,
) -> bool:
    report_id = f"auto-{prefix}-{date_text}"
    reports = list(public_bundle.get("reports", []))
    if any(report.get("id") == report_id for report in reports):
        return False
    if len(text) < 80:
        raise ValueError(f"article body too short ({len(text)} chars)")
    reports.append({
        "id": report_id,
        "institution": institution,
        "title": title,
        "publishedDate": date_text,
        "pages": None,
        "reportType": report_type,
        "fileName": None,
        "publicPdf": None,
        "sourceUrl": source_url,
        "side": side,
        "department": department,
        "text": text[:max_len],
        "source": "auto-agent",
    })
    public_bundle["reports"] = cap_auto_reports(reports, AUTO_LIMITS)
    return True


def update_amundi(public_bundle: dict) -> tuple[bool, str]:
    soup = BeautifulSoup(get(AMUNDI_WMD_LIST).text, "html.parser")
    target = None
    for anchor in soup.find_all("a", href=True):
        href = anchor["href"]
        text = clean_space(anchor.get_text(" ", strip=True))
        if "/article/" not in href or "Weekly Market Directions" not in text:
            continue
        date_match = re.search(r"(\d{1,2})/(\d{1,2})/(20\d\d)", text)
        if date_match:
            day = f"{date_match.group(3)}-{date_match.group(2).zfill(2)}-{date_match.group(1).zfill(2)}"
            target = (day, urljoin(AMUNDI_ORIGIN, href))
            break
    if not target:
        return False, "Amundi: no Weekly Market Directions article found"
    date_text, article_url = target
    soup = BeautifulSoup(get(article_url).text, "html.parser")
    title = meta_content(soup, "og:title") or "Weekly Market Directions"
    main = soup.select_one("main") or soup.select_one("article")
    body = clean_space(main.get_text(" ", strip=True)) if main else clean_space(soup.get_text(" ", strip=True))
    added = add_text_article_report(
        public_bundle, institution="Amundi", title=title, date_text=date_text, source_url=article_url,
        side="Buyside", department="Amundi Investment Institute · Weekly Market Directions",
        report_type="Weekly Market Directions", text=body, prefix="amundi-weekly-market-directions",
    )
    return (True, f"Amundi: added Weekly Market Directions {date_text}") if added else (False, f"Amundi: already have {date_text}")


def update_hsbc_am(public_bundle: dict) -> tuple[bool, str]:
    soup = BeautifulSoup(get(HSBC_AM_LIST).text, "html.parser")
    target = None
    for anchor in soup.find_all("a", href=True):
        href = anchor["href"]
        if "investment-weekly-" not in href.lower():
            continue
        target = urljoin(HSBC_AM_ORIGIN, href)
        break
    if not target:
        return False, "HSBC AM: no Investment Weekly article found"
    slug_match = re.search(r"investment-weekly-(\d{1,2})-([a-z]+)-(20\d\d)", target, re.I)
    date_text = None
    if slug_match:
        try:
            date_text = datetime.strptime(f"{slug_match.group(1)} {slug_match.group(2)} {slug_match.group(3)}", "%d %B %Y").date().isoformat()
        except ValueError:
            date_text = None
    article = BeautifulSoup(get(target).text, "html.parser")
    title = meta_content(article, "description", "og:description") or meta_content(article, "og:title") or "Investment Weekly"
    if not date_text:
        return False, "HSBC AM: cannot parse article date"
    paragraphs = []
    skip_phrases = ("we take your security very seriously", "if you are seeing this message", "older, unsupported browser", "share this")
    for raw in (article.select("main p") or article.find_all("p")):
        paragraph = clean_space(raw.get_text(" ", strip=True))
        lower = paragraph.lower()
        if len(paragraph) < 55 or any(phrase in lower for phrase in skip_phrases):
            continue
        if paragraph not in paragraphs:
            paragraphs.append(paragraph)
    body = "\n".join(paragraphs)
    body = f"HSBC Asset Management — Investment Weekly\n{title}\n{date_text}\n{body}"
    added = add_text_article_report(
        public_bundle, institution="HSBC", title=title, date_text=date_text, source_url=target,
        side="Buyside", department="HSBC Asset Management · Investment Weekly (Hong Kong)",
        report_type="Investment Weekly", text=body, prefix="hsbc-investment-weekly",
    )
    return (True, f"HSBC AM: added Investment Weekly {date_text}") if added else (False, f"HSBC AM: already have {date_text}")


def update_edward_jones(public_bundle: dict) -> tuple[bool, str]:
    html_text = get(EDWARD_JONES_PAGE).text
    date_match = re.search(r'"dateModified"\s*:\s*"(20\d\d-\d\d-\d\d)', html_text)
    if not date_match:
        return False, "Edward Jones: no dateModified found"
    date_text = date_match.group(1)
    soup = BeautifulSoup(html_text, "html.parser")
    title = meta_content(soup, "og:title") or "Weekly market wrap"
    main = soup.select_one("main") or soup.select_one("article")
    body = clean_space(main.get_text(" ", strip=True)) if main else ""
    body = f"Edward Jones — Weekly Market Update\n{title}\n{date_text}\n{body}"
    added = add_text_article_report(
        public_bundle, institution="Edward Jones", title=title, date_text=date_text, source_url=EDWARD_JONES_PAGE,
        side="Sellside", department="Edward Jones · Weekly Market Update",
        report_type="Weekly Market Update", text=body, prefix="edward-jones-weekly-market-update",
    )
    return (True, f"Edward Jones: added Weekly Market Update {date_text}") if added else (False, f"Edward Jones: already have {date_text}")


def update_schwab_weekly(public_bundle: dict) -> tuple[bool, str]:
    soup = BeautifulSoup(get(SCHWAB_WEEKLY_PAGE, timeout=60).text, "html.parser")
    main = soup.select_one("main") or soup
    flat = clean_space(main.get_text(" ", strip=True))
    date_match = re.search(
        r"(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(20\d\d)",
        flat,
    )
    if not date_match:
        return False, "Schwab: no article date found on Weekly Trader's Outlook page"
    date_text = parse_month_date(f"{date_match.group(1)} {date_match.group(2)}, {date_match.group(3)}")
    if not date_text:
        return False, "Schwab: cannot parse Weekly Trader's Outlook date"
    title_node = soup.find("h1")
    title = clean_space(title_node.get_text(" ", strip=True)) if title_node else meta_content(soup, "og:title")
    title = title or "Weekly Trader's Outlook"
    paragraphs: list[str] = []
    for raw in main.find_all("p"):
        paragraph = clean_space(raw.get_text(" ", strip=True))
        if len(paragraph) < 55 or paragraph in paragraphs:
            continue
        paragraphs.append(paragraph)
    body = "\n".join(paragraphs)
    body = f"Charles Schwab — Weekly Trader's Outlook\n{title}\n{date_text}\n{body}"
    added = add_text_article_report(
        public_bundle,
        institution="Schwab",
        title=title,
        date_text=date_text,
        source_url=SCHWAB_WEEKLY_PAGE,
        side="Sellside",
        department="Charles Schwab · Schwab Center for Financial Research — Weekly Trader's Outlook",
        report_type="Weekly Trader's Outlook",
        text=body,
        prefix="schwab-weekly-traders-outlook",
    )
    return (True, f"Schwab: added Weekly Trader's Outlook {date_text}") if added else (False, f"Schwab: already have {date_text}")


def update_fidelity_market_sense(public_bundle: dict) -> tuple[bool, str]:
    today = datetime.now(timezone.utc).date()
    candidate = today - timedelta(days=(today.weekday() - 1) % 7)
    existing_ids = {report.get("id") for report in public_bundle.get("reports", [])}
    for _ in range(12):
        date_text = candidate.isoformat()
        report_id = f"auto-fidelity-market-sense-{date_text}"
        if report_id in existing_ids:
            return False, f"Fidelity: already have Market Sense {date_text}"
        pdf_url = FIDELITY_MARKET_SENSE_BASE.format(date=candidate.strftime("%m%d%y"))
        try:
            response = requests.get(pdf_url, headers=HEADERS, timeout=50)
        except requests.RequestException:
            candidate -= timedelta(days=7)
            continue
        if response.status_code == 200 and response.content.startswith(b"%PDF-"):
            return add_buyside_or_sellside_pdf_report(
                public_bundle,
                institution="Fidelity",
                title="Fidelity Viewpoints: Market Sense",
                date_text=date_text,
                filename="fidelity-market-sense.pdf",
                pdf_url=pdf_url,
                source_url=pdf_url,
                side="Buyside",
                department="Fidelity Viewpoints · Market Sense (Fidelity Investments)",
                report_type="Market Sense Weekly",
                max_pages=4,
            )
        candidate -= timedelta(days=7)
    return False, "Fidelity: no accessible Market Sense PDF found in recent Tuesdays"


def update_ibkr_campus(public_bundle: dict) -> tuple[bool, str]:
    soup = BeautifulSoup(get(IBKR_TRADERS_INSIGHT_LIST, timeout=60).text, "html.parser")
    article_urls: list[str] = []
    for anchor in soup.find_all("a", href=True):
        href = str(anchor["href"]).split("#")[0].split("?")[0]
        if "/campus/traders-insight/ibkr-market-insights/" not in href:
            continue
        full_url = urljoin(IBKR_ORIGIN, href)
        if full_url not in article_urls:
            article_urls.append(full_url)
        if len(article_urls) >= 2:
            break
    if not article_urls:
        return False, "IBKR: no IBKR Market Insights articles found on Campus listing"
    changed = False
    messages: list[str] = []
    for article_url in article_urls:
        slug = article_url.rstrip("/").rsplit("/", 1)[-1]
        try:
            article = BeautifulSoup(get(article_url, timeout=60).text, "html.parser")
            published = meta_content(article, "article:published_time")
            date_match = re.match(r"(20\d\d-\d\d-\d\d)", published)
            if not date_match:
                messages.append(f"{slug}: no published date")
                continue
            date_text = date_match.group(1)
            heading = article.find("h1")
            title = clean_space(heading.get_text(" ", strip=True)) if heading else meta_content(article, "og:title").split("|")[0].strip()
            title = title or "IBKR Market Insights"
            main = article.select_one("main") or article.select_one("article")
            body = clean_space(main.get_text(" ", strip=True)) if main else ""
            body = f"Interactive Brokers — IBKR Campus, Traders' Insight\n{title}\n{date_text}\n{body}"
            added = add_text_article_report(
                public_bundle,
                institution="IBKR",
                title=title,
                date_text=date_text,
                source_url=article_url,
                side="Sellside",
                department="Interactive Brokers · IBKR Campus — Traders' Insight",
                report_type="Traders' Insight",
                text=body,
                prefix=f"ibkr-campus-{slug}",
            )
            if added:
                changed = True
                messages.append(f"added {title[:48]} {date_text}")
        except Exception as exc:
            messages.append(f"{slug}: {type(exc).__name__}: {str(exc)[:70]}")
    if changed:
        return True, "IBKR: " + "; ".join(messages)
    return False, "IBKR: " + ("; ".join(messages) if messages else "already have latest market insights")


def extract_data_tags(institution: str, text: str, title: str = "") -> list[dict]:
    """Return 1-3 (data name, numeric value) tag pairs used as the report's evidence."""
    flat = clean_space(text)
    pairs: list[dict] = []

    def add(name: str, value: str) -> None:
        value = clean_space(value).replace(" %", "%")
        if not value or len(value) > 28:
            return
        if any(existing["name"].lower() == name.lower() for existing in pairs):
            return
        if len(pairs) < 3:
            pairs.append({"name": name, "value": value})

    def first(pattern: str, flags: int = re.I):
        return re.search(pattern, flat, flags)

    if institution == "GS":
        match = first(r"year-end 2027 target of ([\d,]+)[^.]{0,100}?~?(\d+(?:\.\d+)?)% implied upside")
        if match:
            add("S&P 500 2027 Target", match.group(1).rstrip(","))
            add("Implied Upside", f"~{match.group(2)}%")
        match = first(r"S&P 500 ending (up|down) ([\d.]+)%")
        if match:
            sign = "+" if match.group(1).lower() == "up" else "-"
            add("S&P 500 Weekly", f"{sign}{match.group(2)}%")
    elif institution == "Nomura":
        match = first(r"real rates are over (\d+)\s*bps")
        if match:
            add("US Real Rates", f">{match.group(1)}bps")
        match = first(r"(\d+)\s+hikes are already in the price")
        if match:
            add("Rate Hikes Priced In", match.group(1))
    elif institution == "BlackRock":
        match = first(r"10[- ]year yields?[^.]{0,90}?to\s+(\d+(?:\.\d+)?%)")
        if match:
            add("10Y UST Yield", match.group(1))
        match = first(r"S&P 500 (fell|gained|rose|declined|slipped)\s+(\d+(?:\.\d+)?%)")
        if match:
            sign = "-" if match.group(1).lower() in {"fell", "declined", "slipped"} else "+"
            add("S&P 500 Weekly", f"{sign}{match.group(2)}")
    elif institution == "First Trust":
        match = first(r"Real GDP will end up growing close to ([\d.]+%)")
        if match:
            add("2026 Real GDP Growth", match.group(1))
        match = first(r"Data center spending \(for AI\) nearly doubled to over \$([\d,.]+ billion)")
        if match:
            add("AI Data Center Spending", f">${match.group(1)}")
    elif institution == "Wells Fargo":
        match = first(r"10-year Treasury rose from [\d.]+%[^.]{0,80}?to ([\d.]+%)")
        if match:
            add("10Y UST Yield", match.group(1))
        match = first(r"CPI\)?\s+inflation clocked in at ([\d.]+%)")
        if match:
            add("Headline CPI (YoY)", match.group(1))
        match = first(r"core CPI[^.]{0,60}?at ([\d.]+%)")
        if match:
            add("Core CPI (YoY)", match.group(1))
    elif institution == "TD":
        match = first(r"Federal Reserve \(Fed Funds Rate\)\s*([\d.]+\s*-\s*[\d.]+%)")
        if match:
            add("Fed Funds Target", match.group(1).replace(" - ", "–"))
        match = first(r"Bank of Canada \(Overnight Rate\)\s*([\d.]+%)")
        if match:
            add("BoC Overnight Rate", match.group(1))
    elif institution == "Edward Jones":
        match = first(r"WTI lower by about (\d+)% from recent highs")
        if match:
            add("WTI vs Recent Highs", f"-{match.group(1)}%")
    elif institution == "Scotiabank":
        match = first(r"Autos represent about (\d+)% of merchandise exports")
        if match:
            add("Autos Export Share", f"{match.group(1)}%")
        match = first(r"threatened imposition of a (\d+)% auto tariff")
        if match:
            add("US Auto Tariff", f"{match.group(1)}%")
    elif institution == "Amundi":
        match = first(r"(\d+)\s*bps")
        if match:
            add("Rates", f"{match.group(1)}bps")
    elif institution == "HSBC":
        match = first(r"corporate yields above (\d+(?:\.\d+)?%)")
        if match:
            add("Corporate Yields", f">{match.group(1)}")
    elif institution == "MS":
        match = first(r"share of goods and services trending over 3% inflation, which has risen to (\d+)%")
        if match:
            add("Inflation Breadth", f"{match.group(1)}%")
    elif institution == "BofA":
        match = first(r"unemployment rate among recent college graduates has declined to ([\d.]+%)")
        if match:
            add("Recent Grad Unemployment", match.group(1))
        match = first(r"were unfilled[^.]{0,110}?up (\d+)% from a year ago")
        if match:
            add("Unfilled Jobs (YoY)", f"+{match.group(1)}%")
        match = first(r"unemployment rate among recent college graduates[^.]{0,80}?to ([\d.]+%)")
        if match:
            add("Recent Grad Unemployment", match.group(1))
    elif institution == "JPM":
        match = first(r"US Core PCE price index \(m/m\)\s+\w+\s+([\d.]+%)")
        if match:
            add("US Core PCE (MoM)", match.group(1))
        match = first(r"US Headline PCE price index \(m/m\)\s+\w+\s+([\d.]+%)")
        if match:
            add("US Headline PCE (MoM)", match.group(1))
    elif institution == "Apollo":
        match = first(r"(\d+)\s+cents for every dollar")
        if match:
            add("Benefit per $1 Paid", f"{match.group(1)} cents")
        match = first(r"Europe currently accounts for about ([\d.]+%) of global AI compute, compared with ([\d.]+%) for the US and ([\d.]+%) for China")
        if match:
            add("Europe AI Compute Share", match.group(1))
            add("US AI Compute Share", match.group(2))
    elif institution == "Schwab":
        match = first(r"SPX is on track to be (up|down) roughly ([\d.]+%) this week")
        if match:
            sign = "+" if match.group(1) == "up" else "-"
            add("S&P 500 Weekly", f"{sign}{match.group(2)}")
        match = first(r"annual core \(([\d.]+%)\)")
        if match:
            add("Annual Core Inflation", match.group(1))
        match = first(r"10-year yields?[^.]{0,65}?\(([\d.]+%)")
        if match:
            add("10Y UST Yield", match.group(1))
    elif institution == "Fidelity":
        match = first(r"S&P 500[^.]{0,160}?([+-]?\d+(?:\.\d+)?)\s*%\s*total return")
        if match:
            value = match.group(1)
            add("S&P 500 YTD Total Return", f"+{value}%" if not value.startswith(("+", "-")) else f"{value}%")
    elif institution == "IBKR":
        match = first(r"all (\d+) S&P 500 \(SPX\) sectors are lower")
        if match:
            add("S&P 500 Sectors Lower", f"{match.group(1)} of {match.group(1)}")
        match = first(r"declining stocks are outpacing advancers by more than ([\d.]+):1")
        if match:
            add("Decliners / Advancers", f">{match.group(1)}:1")
    return pairs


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
        ("First Trust", lambda: update_first_trust(public_bundle)),
        ("Wells Fargo", lambda: update_wells_fargo(public_bundle)),
        ("TD", lambda: update_td_economics(public_bundle)),
        ("Scotiabank", lambda: update_scotiabank(public_bundle)),
        ("Amundi", lambda: update_amundi(public_bundle)),
        ("HSBC", lambda: update_hsbc_am(public_bundle)),
        ("Edward Jones", lambda: update_edward_jones(public_bundle)),
        ("Schwab", lambda: update_schwab_weekly(public_bundle)),
        ("Fidelity", lambda: update_fidelity_market_sense(public_bundle)),
        ("IBKR", lambda: update_ibkr_campus(public_bundle)),
        ("Brookfield", lambda: update_brookfield(public_bundle)),
    ):
        try:
            changed, message = updater()
            results.append((name, changed, message))
        except Exception as error:  # keep other public sources moving if one changes its page
            results.append((name, False, f"{name}: FAILED — {type(error).__name__}: {error}"))
    kept = cap_auto_reports(public_bundle.get("reports", []), AUTO_LIMITS)
    for report in kept:
        report["dataTags"] = extract_data_tags(report.get("institution", ""), report.get("text", ""), report.get("title", ""))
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

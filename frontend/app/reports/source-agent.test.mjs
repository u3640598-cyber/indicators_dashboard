import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  createAgentSource,
  filterNewsItems,
  normalizeFileType,
  normalizeInstitution,
  parseBlackRockWeeklyPage,
  parseGoogleNewsRss,
  uniqueSourceName,
} from "./source-agent.ts";
import { DEFAULT_REPORT_API_SETTINGS } from "./reports-types.ts";

test("institution aliases resolve to canonical names, domains and landing pages", () => {
  const blk = normalizeInstitution("Black Rock");
  assert.equal(blk.canonical, "BlackRock");
  assert.equal(blk.domain, "blackrock.com");
  assert.equal(blk.kind, "blackrock");
  assert.equal(normalizeInstitution("Morgan Stanley").canonical, "MS");
  assert.equal(normalizeInstitution("J.P. Morgan").canonical, "JPM");
  assert.equal(normalizeInstitution("Point 72").canonical, "Point72");
  const custom = normalizeInstitution("Acme Research");
  assert.equal(custom.canonical, "Acme Research");
  assert.equal(custom.domain, "");
  assert.equal(custom.landingUrl.startsWith("https://www.google.com/search"), true);
});

test("file types are normalized and duplicate source names get （1）, （2） suffixes", () => {
  assert.equal(normalizeFileType("weekly commentary"), "Weekly Commentary");
  assert.equal(normalizeFileType("outlook"), "Investment Outlook");
  assert.equal(uniqueSourceName("BlackRock-Weekly Commentary", []), "BlackRock-Weekly Commentary");
  assert.equal(uniqueSourceName("BlackRock-Weekly Commentary", ["BlackRock-Weekly Commentary"]), "BlackRock-Weekly Commentary（1）");
  assert.equal(uniqueSourceName("BlackRock-Weekly Commentary", ["BlackRock-Weekly Commentary", "BlackRock-Weekly Commentary（1）"]), "BlackRock-Weekly Commentary（2）");
  const first = createAgentSource({ institution: "BlackRock", fileType: "weekly commentary", existingSources: [], id: "one", now: "2026-12-30T00:00:00Z" });
  assert.equal(first.name, "BlackRock-Weekly Commentary");
  assert.equal(first.method, "blackrock-weekly");
  assert.equal(first.enabled, true);
  assert.match(first.landingUrl, /blackrock\.com/);
  const second = createAgentSource({ institution: "BlackRock", fileType: "weekly commentary", existingSources: [first], id: "two" });
  assert.equal(second.name, "BlackRock-Weekly Commentary（1）");
  assert.equal(second.method, "blackrock-weekly");
});

test("generic institution + file type creates a toggleable official-domain news-search source", () => {
  const ms = createAgentSource({ institution: "MS", fileType: "Weekly Commentary", existingSources: [] });
  assert.equal(ms.name, "MS-Weekly Commentary");
  assert.equal(ms.method, "news-search");
  assert.ok(ms.feedUrl.startsWith("https://news.google.com/rss/search?q="));
  assert.ok(decodeURIComponent(ms.feedUrl).includes("site:morganstanley.com"));
  assert.ok(ms.note.includes("morganstanley.com"));
  const custom = createAgentSource({ institution: "Acme", fileType: "Macro Research", existingSources: [] });
  assert.equal(custom.name, "Acme-Macro Research");
  assert.equal(custom.domain, "");
  assert.equal(custom.method, "news-search");
});

test("BlackRock weekly page parser finds latest official PDF URL, date, title and description", () => {
  const html = `<html><head><meta name="description" content="AI &amp; markets weekly commentary"></head><body>
    <h1>Weekly market commentary</h1>
    <a href="/gls-download/literature/market-commentary/weekly-investment-commentary-en-us-20261214-the-next-phase-of-the-ai-revolution.pdf">Download full commentary (PDF)</a>
  </body></html>`;
  const doc = parseBlackRockWeeklyPage(html, "https://www.blackrock.com/corporate/insights/blackrock-investment-institute/global-weekly-commentary");
  assert.ok(doc);
  assert.equal(doc.url, "https://www.blackrock.com/us/individual/literature/market-commentary/weekly-investment-commentary-en-us-20261214-the-next-phase-of-the-ai-revolution.pdf");
  assert.equal(doc.fileName, "weekly-investment-commentary-en-us-20261214-the-next-phase-of-the-ai-revolution.pdf");
  assert.equal(doc.publishedDate, "2026-12-14");
  assert.equal(doc.title, "The Next Phase of the AI Revolution");
  assert.ok(doc.description.includes("AI & markets"));
  assert.equal(parseBlackRockWeeklyPage("<html>no document</html>", "https://www.blackrock.com/"), null);
});

test("Google News RSS parsing and filtering produce recent matching text items", () => {
  const xml = `<rss><channel>
    <item><title>Weekly market commentary - BlackRock</title><link>https://news.google.com/rss/articles/aaa</link><pubDate>Mon, 14 Dec 2026 08:00:00 GMT</pubDate><description>&lt;a href="x"&gt;AI &amp; markets this week&lt;/a&gt;</description><source url="https://www.blackrock.com">BlackRock</source></item>
    <item><title>Careers &amp; Internships</title><link>https://news.google.com/rss/articles/bbb</link><pubDate>Tue, 15 Dec 2026 08:00:00 GMT</pubDate><description>Join our team</description><source>BlackRock</source></item>
  </channel></rss>`;
  const items = parseGoogleNewsRss(xml, 10);
  assert.equal(items.length, 2);
  assert.equal(items[0].title, "Weekly market commentary - BlackRock");
  assert.equal(items[0].description, "AI & markets this week");
  assert.equal(items[0].publishedDate, "2026-12-14");
  assert.equal(items[0].source, "BlackRock");
  const filtered = filterNewsItems(items, "Weekly Commentary", 3);
  assert.equal(filtered.length, 1);
  assert.ok(filtered[0].title.includes("Weekly market commentary"));
  assert.equal(DEFAULT_REPORT_API_SETTINGS.apiName, "本网站");
});

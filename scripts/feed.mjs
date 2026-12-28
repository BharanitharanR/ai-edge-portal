// Machine-readable feed for AI on the Edge.
// Emits feed.json (clean original hrefs + dates) and feed.xml (RSS 2.0)
// from the same items as data.json, so consumers never scrape the page
// or paste links by hand. Called by scripts/update.mjs after every
// data.json write, and by scripts/make-feed.mjs to backfill/regenerate.
import { writeFile } from "node:fs/promises";

export const SITE = {
  title: "AI on the Edge",
  url: "https://verticals.co.in/blog",
  feedUrl: "https://bharanitharanr.github.io/ai-edge-portal/feed.json",
  rssUrl: "https://bharanitharanr.github.io/ai-edge-portal/feed.xml",
  baseUrl: "https://bharanitharanr.github.io/ai-edge-portal/",
};

const dateOnly = (v) => (typeof v === "string" && v.length >= 10 ? v.slice(0, 10) : null);
const cleanUrl = (raw) => {
  try {
    const u = new URL(String(raw).trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    for (const p of [...u.searchParams.keys()]) {
      if (/^(utm_|ref$|source$)/.test(p)) u.searchParams.delete(p);
    }
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
};

// Newest picked first (featured first within a day), then unpicked
// history by collected/published date, newest first.
export function feedItems(items) {
  const rows = (items ?? [])
    .map((i) => {
      const url = cleanUrl(i.url);
      if (!url || !i.title) return null;
      const pickedDate = dateOnly(i.pickedDate);
      const row = {
        title: i.title,
        url,
        source: i.source ?? null,
        publishedDate: dateOnly(i.publishedAt),
        pickedDate,
        collectedDate: dateOnly(i.firstSeenAt) ?? pickedDate,
        group: i.topic ?? null,
        featured: Boolean(i.featured),
        summary: i.summary ?? i.nugget ?? null,
      };
      if (i.image) row.image = new URL(i.image, SITE.baseUrl).toString();
      return row;
    })
    .filter(Boolean);
  const key = (r) => r.pickedDate ?? "";
  // Stable sort: within a picked day, data.json order (editorial) is kept.
  rows.sort((a, b) =>
    key(b).localeCompare(key(a)) ||
    Number(b.featured) - Number(a.featured) ||
    (key(a) ? 0 :
      (b.collectedDate ?? "").localeCompare(a.collectedDate ?? "") ||
      (b.publishedDate ?? "").localeCompare(a.publishedDate ?? "")));
  return rows;
}

export function buildFeed(items, generatedAt = new Date().toISOString()) {
  const rows = feedItems(items);
  return {
    title: SITE.title,
    url: SITE.url,
    feedUrl: SITE.feedUrl,
    generatedAt,
    count: rows.length,
    items: rows,
  };
}

const escXml = (s) =>
  String(s ?? "").replace(/[<>&'"]/g, (c) =>
    ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]));

export function buildRss(items, generatedAt = new Date().toISOString()) {
  const rows = feedItems(items);
  const pub = (r) => {
    const d = new Date(`${r.pickedDate ?? r.collectedDate ?? r.publishedDate ?? generatedAt.slice(0, 10)}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? new Date(generatedAt).toUTCString() : d.toUTCString();
  };
  const entries = rows.map((r) => [
    "    <item>",
    `      <title>${escXml(r.title)}</title>`,
    `      <link>${escXml(r.url)}</link>`,
    `      <guid isPermaLink="true">${escXml(r.url)}</guid>`,
    `      <pubDate>${pub(r)}</pubDate>`,
    r.summary ? `      <description>${escXml(r.summary)}</description>` : null,
    r.source ? `      <source>${escXml(r.source)}</source>` : null,
    r.group ? `      <category>${escXml(r.group)}</category>` : null,
    r.featured ? "      <category>Featured</category>" : null,
    r.image ? `      <enclosure url="${escXml(r.image)}" type="image/svg+xml" />` : null,
    "    </item>",
  ].filter(Boolean).join("\n")).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escXml(SITE.title)}</title>
    <link>${escXml(SITE.url)}</link>
    <atom:link href="${escXml(SITE.rssUrl)}" rel="self" type="application/rss+xml" />
    <lastBuildDate>${new Date(generatedAt).toUTCString()}</lastBuildDate>
${entries}
  </channel>
</rss>
`;
}

export async function writeFeeds(items, generatedAt = new Date().toISOString()) {
  const feed = buildFeed(items, generatedAt);
  await writeFile(new URL("../feed.json", import.meta.url), `${JSON.stringify(feed, null, 2)}\n`);
  await writeFile(new URL("../feed.xml", import.meta.url), buildRss(items, generatedAt));
  await writeSeo(items, generatedAt);
  return feed;
}

export async function writeSeo(items, generatedAt = new Date().toISOString()) {
  const rows = feedItems(items);
  const last = rows[0]?.pickedDate ?? generatedAt.slice(0,10);
  const urls = [["",last],["archive.html",last],["feed.xml",last]];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([p,d])=>`  <url><loc>${SITE.baseUrl}${p}</loc><lastmod>${d}</lastmod></url>`).join("\n")}\n</urlset>\n`;
  await writeFile(new URL("../sitemap.xml", import.meta.url), sitemap);
  await writeFile(new URL("../robots.txt", import.meta.url), `User-agent: *\nAllow: /\nSitemap: ${SITE.baseUrl}sitemap.xml\n`);
  const escHtml = escXml;
  const byDate = {};
  for (const r of rows) { const d=r.pickedDate??r.collectedDate??"Earlier"; (byDate[d]=byDate[d]||[]).push(r); }
  const body = Object.entries(byDate).map(([d,v])=>`<h2>${escHtml(d)}</h2><ul>${v.map(r=>`<li><a href="${escHtml(r.url)}" rel="noopener">${escHtml(r.title)}</a> , ${escHtml(r.source??"")}</li>`).join("")}</ul>`).join("\n");
  const archive = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Archive, AI on the Edge</title><meta name="description" content="AI on the Edge archive. Curated by Bharani."><link rel="canonical" href="${SITE.baseUrl}archive.html"></head><body><main><h1>AI on the Edge</h1><p><a href="./">Today</a></p>${body}</main></body></html>\n`;
  await writeFile(new URL("../archive.html", import.meta.url), archive);
}

// Daily updater for the public AI Edge Portal (GitHub Pages).
//
// Mirrors the Muse portal's sourcing exactly: the same authority roster,
// feed caps, frontier filter, 21-day intake window and topic taxonomy.
// The portal is history (ai_edge_daily_urls skill): it merges fresh feed
// items into data.json append-only and never deletes old items, preserving
// topic tags / nuggets already enriched by the Muse portal. Duplicates
// are dropped by canonical URL, then by title core. Order is always
// published date descending: today, yesterday, earlier.
// The Muse portal also publishes its full snapshot to data.json after each
// daily scout, so this script is the independent safety net that keeps the
// public page current even if that publish is delayed.
import { readFile, writeFile } from "node:fs/promises";
import { writeFeeds } from "./feed.mjs";

const DAY = 24 * 60 * 60 * 1000;

const TOPICS = [
  "Agents & harnesses",
  "Models & reasoning",
  "Context & memory",
  "Evals, safety & alignment",
  "Robotics & world models",
  "AI for science",
  "Compute & infrastructure",
  "Open weights",
  "Multimodal & media",
  "Products & industry",
  "Policy & society",
  "Ideas & outlook",
];

const TOPIC_KEYWORDS = [
  ["Context & memory", /\b(context window|context engineering|memory|retrieval|rag|long[- ]context|kv cache)\b/i],
  ["Robotics & world models", /\b(robot|world model|embodied|physical ai|humanoid|autonomous|simulation|vla)\b/i],
  ["AI for science", /\b(protein|biology|chemistry|physics|mathematics|math proof|medicine|drug|genom|materials|climate|scientific discovery)\b/i],
  ["Evals, safety & alignment", /\b(eval|benchmark|alignment|safety|interpretability|red[- ]team|jailbreak|deception|oversight)\b/i],
  ["Compute & infrastructure", /\b(gpu|chip|data ?cent|inference serving|compute|tpu|cluster|energy|power|semiconductor)\b/i],
  ["Open weights", /\b(open[- ]weights?|open[- ]source|apache|mit licence|mit license)\b/i],
  ["Multimodal & media", /\b(image generation|video generation|audio|voice|speech|multimodal|vision model|music)\b/i],
  ["Agents & harnesses", /\b(agent|agentic|tool use|harness|coding assistant|computer use|mcp)\b/i],
  ["Policy & society", /\b(regulation|policy|government|geopolitic|labour|labor|jobs|education|society|law)\b/i],
  ["Models & reasoning", /\b(model|reasoning|training|transformer|llm|language model|fine-?tun|reinforcement|distill)\b/i],
  ["Products & industry", /\b(launch|product|enterprise|funding|acquisition|revenue|customers?|pricing|partnership)\b/i],
];

const FEEDS = [
  { name: "OpenAI", feed: "https://openai.com/news/rss.xml", category: "labs", tier: 1, cap: 8 },
  { name: "Google DeepMind", feed: "https://deepmind.google/blog/rss.xml", category: "labs", tier: 1, cap: 8 },
  { name: "Google AI", feed: "https://blog.google/technology/ai/rss/", category: "labs", tier: 1, cap: 6, filter: true },
  { name: "Google Research", feed: "https://research.google/blog/rss/", category: "labs", tier: 2, cap: 5 },
  { name: "Mistral AI", feed: "https://mistral.ai/rss.xml", category: "labs", tier: 1, cap: 5 },
  { name: "Ai2 (Allen Institute)", feed: "https://allenai.org/rss.xml", category: "labs", tier: 2, cap: 5 },
  { name: "Qwen (Alibaba)", feed: "https://qwenlm.github.io/blog/index.xml", category: "labs", tier: 2, cap: 5 },
  { name: "Apple ML Research", feed: "https://machinelearning.apple.com/rss.xml", category: "papers", tier: 2, cap: 5 },
  { name: "Hugging Face", feed: "https://huggingface.co/blog/feed.xml", category: "labs", tier: 2, cap: 5, filter: true },
  { name: "NVIDIA Developer", feed: "https://developer.nvidia.com/blog/feed/", category: "labs", tier: 2, cap: 5, filter: true },
  { name: "Amazon Science", feed: "https://www.amazon.science/index.rss", category: "labs", tier: 2, cap: 4, filter: true },
  { name: "Import AI · Jack Clark", feed: "https://importai.substack.com/feed", category: "voices", tier: 1, cap: 4 },
  { name: "Interconnects · Nathan Lambert", feed: "https://www.interconnects.ai/feed", category: "voices", tier: 1, cap: 5 },
  { name: "One Useful Thing · Ethan Mollick", feed: "https://www.oneusefulthing.org/feed", category: "voices", tier: 1, cap: 5 },
  { name: "Latent Space · swyx & Alessio", feed: "https://www.latent.space/feed", category: "voices", tier: 1, cap: 5 },
  { name: "Ahead of AI · Sebastian Raschka", feed: "https://magazine.sebastianraschka.com/feed", category: "voices", tier: 1, cap: 4 },
  { name: "Dwarkesh Patel", feed: "https://www.dwarkesh.com/feed", category: "voices", tier: 1, cap: 4 },
  { name: "Simon Willison", feed: "https://simonwillison.net/atom/everything/", category: "voices", tier: 2, cap: 5, filter: true },
];

const SEARCH_SOURCES = ["Anthropic", "Microsoft AI", "Meta AI", "xAI"];

const FRONTIER =
  /\b(agent|agents|agentic|llm|language model|reasoning|world model|robot|inference|training|benchmark|open weights|multimodal|context window|memory|alignment|frontier|gpt|claude|gemini|llama|transformer|diffusion|evals?|fine-?tun|rlhf|reinforcement|embedding|token|gpu|compute|scaling|superintelligence|agi)\b/i;
const PAPERISH = /\b(technical report|white ?paper|model card|research paper|system card|arxiv)\b/i;

function canonical(raw) {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    for (const p of [...u.searchParams.keys()]) {
      if (/^(utm_|ref$|source$|s$|t$)/.test(p) && !u.hostname.includes("x.com")) u.searchParams.delete(p);
    }
    if (u.hostname === "twitter.com" || u.hostname === "www.twitter.com") u.hostname = "x.com";
    u.hash = "";
    let s = u.toString();
    if (s.endsWith("/") && u.pathname.length > 1) s = s.slice(0, -1);
    return s;
  } catch {
    return null;
  }
}

function decodeEntities(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m?.[1] ? decodeEntities(m[1]) : null;
}

function fallbackTopic(title, excerpt) {
  const text = `${title} ${excerpt ?? ""}`;
  for (const [topic, re] of TOPIC_KEYWORDS) if (re.test(text)) return topic;
  return "Ideas & outlook";
}

function parseFeed(xml, src) {
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
  const out = [];
  const cutoff = Date.now() - 21 * DAY;
  for (const block of blocks) {
    const title = tag(block, "title");
    if (!title || title.length < 8) continue;
    let link = tag(block, "link");
    if (!link || !/^https?:\/\//.test(link)) {
      const links = [...block.matchAll(/<link[^>]*href="([^"]+)"[^>]*>/gi)];
      const alt = links.find((l) => !/rel="(self|edit|replies)"/i.test(l[0]));
      link = alt?.[1] ?? links[0]?.[1] ?? null;
    }
    if (!link) continue;
    const url = canonical(link);
    if (!url) continue;
    const dateRaw = tag(block, "pubDate") ?? tag(block, "published") ?? tag(block, "updated") ?? tag(block, "dc:date");
    const published = dateRaw ? new Date(dateRaw) : null;
    if (!published || Number.isNaN(published.getTime())) continue;
    if (published.getTime() < cutoff || published.getTime() > Date.now() + DAY) continue;
    if (src.filter && !FRONTIER.test(title)) continue;
    const excerptRaw =
      tag(block, "description") ?? tag(block, "summary") ?? tag(block, "content:encoded") ?? tag(block, "content");
    const excerpt = excerptRaw && excerptRaw.length > 20 ? excerptRaw.slice(0, 900) : null;
    const firstSentence = excerpt?.split(/(?<=[.!?])\s/)[0]?.slice(0, 240) ?? null;
    out.push({
      url,
      title: title.slice(0, 300),
      source: src.name,
      category: src.category === "labs" && PAPERISH.test(title) ? "papers" : src.category,
      tier: src.tier,
      publishedAt: published.toISOString(),
      firstSeenAt: new Date().toISOString(),
      topic: fallbackTopic(title, excerpt),
      nugget: firstSentence && firstSentence.length > 25 ? firstSentence : null,
    });
  }
  out.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  return out.slice(0, src.cap);
}

async function fetchFeed(src) {
  const res = await fetch(src.feed, {
    signal: AbortSignal.timeout(30_000),
    headers: {
      "user-agent": "Mozilla/5.0 (compatible; AIEdgePortal/1.0)",
      accept: "application/rss+xml, application/atom+xml, application/xml, text/xml",
    },
  });
  if (!res.ok) throw new Error(`${src.name} feed returned ${res.status}`);
  const xml = await res.text();
  if (!/<(rss|feed)[\s>]/i.test(xml.slice(0, 2000))) throw new Error(`${src.name} did not return a feed`);
  return parseFeed(xml, src);
}

const existing = JSON.parse(await readFile(new URL("../data.json", import.meta.url), "utf8").catch(() => '{"items":[]}'));
// Key history by canonical URL so utm/www/trailing-slash variants of an
// already-saved link are recognised as duplicates, not re-added.
const byUrl = new Map();
for (const i of existing.items ?? []) {
  const key = canonical(i.url) ?? i.url;
  if (!byUrl.has(key)) byUrl.set(key, { ...i, url: key });
}

const settled = await Promise.allSettled(FEEDS.map(fetchFeed));
const fresh = [];
let feedsOk = 0;
for (const s of settled) {
  if (s.status === "fulfilled") {
    feedsOk += 1;
    fresh.push(...s.value);
  } else {
    console.error(String(s.reason));
  }
}
if (feedsOk === 0) {
  console.error("No authoritative feed could be reached; keeping existing data.json.");
  process.exit(1);
}

const merged = new Map();

// Fresh feed items win on facts; enriched topic/nugget from the Muse
// portal (already in data.json) is never downgraded to the keyword guess.
for (const item of fresh) {
  const prev = byUrl.get(item.url);
  merged.set(item.url, {
    ...item,
    firstSeenAt: prev?.firstSeenAt ?? item.firstSeenAt,
    topic: prev?.topic ?? item.topic,
    nugget: prev?.nugget ?? item.nugget,
    // Pick state is editorial, never reset by a feed refresh.
    ...(prev?.pickedDate ? { pickedDate: prev.pickedDate } : {}),
    ...(prev?.featured !== undefined ? { featured: prev.featured } : {}),
    ...(prev?.image ? { image: prev.image } : {}),
  });
}

// History is append-only: every item already in data.json stays, however
// old, whether it came from a feed or the scout. Nothing expires.
let duplicatesSkipped = 0;
for (const [key, item] of byUrl) {
  if (merged.has(key)) continue; // already refreshed from today's feed
  merged.set(key, item);
}

const core = (t) =>
  t.split(/[|—–]/)[0].toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const seenCore = new Set();
const items = [...merged.values()]
  .sort((a, b) =>
    Date.parse(b.publishedAt ?? b.firstSeenAt ?? 0) -
    Date.parse(a.publishedAt ?? a.firstSeenAt ?? 0))
  .filter((i) => {
    const c = core(i.title);
    if (c.length < 12) return true;
    if (seenCore.has(c)) { duplicatesSkipped += 1; return false; }
    seenCore.add(c);
    return true;
  });
  // No cap: history keeps growing, ordered today -> yesterday -> earlier.

const snapshot = {
  generatedAt: new Date().toISOString(),
  publicUrl: "https://bharanitharanr.github.io/ai-edge-portal/",
  items,
  sources: [
    ...FEEDS.map((f) => ({ name: f.name, category: f.category })),
    ...SEARCH_SOURCES.map((name) => ({ name, category: "labs" })),
    { name: "X authorities (daily scout)", category: "x" },
  ],
  topics: TOPICS,
};

await writeFile(new URL("../data.json", import.meta.url), `${JSON.stringify(snapshot, null, 2)}\n`);
// Machine-readable source layer, regenerated on every publish.
await writeFeeds(items, snapshot.generatedAt);
const newCount = items.filter((i) => !byUrl.has(i.url)).length;
console.log(`Wrote data.json: ${items.length} pieces in history (${newCount} new, ${duplicatesSkipped} duplicates skipped) from ${feedsOk}/${FEEDS.length} feeds.`);

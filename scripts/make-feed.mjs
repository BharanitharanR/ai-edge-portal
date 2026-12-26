// Regenerate feed.json + feed.xml from data.json (no fetching).
// Usage: node scripts/make-feed.mjs
import { readFile } from "node:fs/promises";
import { writeFeeds } from "./feed.mjs";

const data = JSON.parse(await readFile(new URL("../data.json", import.meta.url), "utf8"));
const feed = await writeFeeds(data.items ?? [], data.generatedAt ?? new Date().toISOString());
console.log(`Wrote feed.json + feed.xml: ${feed.count} items, generatedAt ${feed.generatedAt}.`);

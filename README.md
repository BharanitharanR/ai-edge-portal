# AI Edge Portal

**Read the source. Skip the opinions.**

The public edition of the AI Edge Portal — the full daily stream of
authoritative AI writing, by date and topic, with links to the originals.
Live at https://bharanitharanr.github.io/ai-edge-portal/ and linked from
https://verticals.co.in/blog/

## What's here

Everything the Muse portal has, mirrored:

- **Lead** — the editor's pick of the newest tier-1 pieces, one per source
- **The stream** — every piece grouped by day, newest first
- **Filters** — labs & companies, Substack voices, X posts, white papers,
  saved; sort by date or by topic; 12 topic tags with counts; search across
  titles, sources, topics and nuggets. Filters collapse after each choice.
- **Topic + nugget** on every piece, bookmarks and read marks in your browser
- **The authority roster** — official lab/company blogs, named Substack
  voices, X authorities and white papers only. No aggregators, no rewrites.

## How it stays updated

- The Muse **AI Edge Portal** is the source of truth. After each daily
  refresh and X/white-paper scout, it publishes its complete snapshot to
  `data.json` in this repo.
- `scripts/update.mjs` pulls the same authority feeds with the same caps
  and filters, merges them into `data.json`, and preserves scout items
  (X, Anthropic, Microsoft AI, Meta AI, xAI) and enriched topic
  tags/nuggets. To also run it as a daily GitHub Action (07:22 IST) as an
  independent safety net, copy `docs/daily-update-workflow.yml` to
  `.github/workflows/update.yml` in the GitHub web UI (the Muse GitHub
  App cannot write workflow files).
- `index.html` renders `data.json` — no build step.

By Bharanitharan Ragunathan.

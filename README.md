# detour

One button. One small independent site. Twelve, then done.

A replacement for StumbleUpon, which shut down in June 2018 and never got one. No feed, no infinite scroll, no account. A session is twelve pages, then the page tells you to go outside.

Live: https://rakderap-hash.github.io/stumbleuponnew/

## How it works

- `public/data/index.json` holds every link the crawler found, with a 384-dim embedding of its title and excerpt.
- The first page is picked with a neutral vector, the average tone of the whole stack. No taste, no profile, no cold-start guesses.
- Vote "more like this" or "less like this" and the taste vector moves, decayed by 0.9, weighted 0.1.
- Score: `cosine(taste, page) * 0.92 + (domain - 0.5) * 0.05 + random * 0.03`. 12% of picks are deliberate exploration.
- Four recent domains cool off, and seen pages never come back.
- All of it lives in `localStorage`. There is no server, no database, no analytics.

## Run it

```
npm install
npm run dev      # crawls once if needed, then serves http://localhost:4173
```

Other scripts:

| command | what it does |
| --- | --- |
| `npm run crawl` | fetches the 20 feeds into `data/pages.json` (gitignored) |
| `npm run index` | embeds every page and writes `public/data/index.json` |
| `npm run serve` | static server for `public/` only |
| `npm test` | taste, ranking, and publish checks |

## Deploy

GitHub Pages serves `public/` straight from the repo. `.github/workflows/pages.yml` uploads it on every push to `main`; `.github/workflows/crawl.yml` refreshes the index at 06:17 UTC daily and commits it, which redeploys.

Nothing to configure. No secrets. The crawler needs no token: `GITHUB_TOKEN` is enough.

## Cost

$0. Static files, a free public repo, two scheduled workflows inside the free Actions minutes. GitHub Pages serves `index.json` with a 10 minute cache, so a fresh crawl shows up within ten minutes.

## Feeds

Twenty hand-picked tech, science, culture and ideas blogs. To add one, append to `FEEDS` in `scripts/crawl.mjs` and rerun the crawl.

## Extension (optional)

`extension/` is a tiny Manifest V3 popup: one click in the toolbar opens a random unseen page. Load it unpacked, see [`extension/README.md`](extension/README.md).

Add `?go` to the site URL and the page redirects straight to the next pick.

## Keys

`space` / `→` next, `↑` more like this, `↓` less, `o` open in a new tab.

import fs from "node:fs/promises";
import { XMLParser } from "fast-xml-parser";
import { decodeEntities } from "./entities.mjs";

const FEEDS = [
  ["https://simonwillison.net/atom/everything/", "tech"],
  ["https://jvns.ca/atom.xml", "tech"],
  ["https://danluu.com/atom.xml", "tech"],
  ["https://www.brendangregg.com/blog/rss.xml", "tech"],
  ["https://blog.codinghorror.com/rss/", "tech"],
  ["https://www.hillelwayne.com/index.xml", "tech"],
  ["https://lethain.com/feeds.xml", "tech"],
  ["https://thesephist.com/index.xml", "tech"],
  ["https://www.arp242.net/feed.xml", "tech"],
  ["https://www.quantamagazine.org/feed/", "science"],
  ["https://nautil.us/feed/", "science"],
  ["https://feeds.kottke.org/main", "culture"],
  ["https://www.themarginalian.org/feed/", "culture"],
  ["https://www.brainpickings.org/feed/", "culture"],
  ["https://longreads.com/feed/", "culture"],
  ["https://marginalrevolution.com/feed", "ideas"],
  ["https://astralcodexten.substack.com/feed", "ideas"],
  ["https://www.technologyreview.com/feed/", "tech"],
  ["https://arstechnica.com/feed/", "tech"],
  ["https://www.atlasobscura.com/feeds/latest", "culture"]
];

const PER_FEED = 14;
const CONCURRENCY = 6;
const TIMEOUT_MS = 15000;
const OUT = "data/pages.json";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  cdataPropName: "__cdata",
  trimValues: true
});

function text(value) {
  if (value == null) return "";
  if (Array.isArray(value)) return value.map(text).join(" ");
  if (typeof value === "object") {
    return text(value["#text"] ?? value["__cdata"] ?? value["@_href"] ?? value.href ?? "");
  }
  return String(value);
}

function clean(html) {
  return decodeEntities(text(html))
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function linkOf(item) {
  const raw = item.link;
  if (Array.isArray(raw)) {
    const alt = raw.find((l) => l && (!l["@_rel"] || l["@_rel"] === "alternate"));
    return text(alt || raw[0]);
  }
  return text(raw) || text(item.id) || text(item.guid);
}

function dateOf(item) {
  const raw = text(item.pubDate || item.published || item.updated || item["dc:date"] || item.date);
  const t = Date.parse(raw);
  return Number.isFinite(t) ? new Date(t).toISOString() : "";
}

function canonical(url) {
  try {
    const u = new URL(url);
    u.hash = "";
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref$|source$)/i.test(key)) u.searchParams.delete(key);
    }
    const path = u.pathname.replace(/\/{2,}/g, "/").replace(/(.)\/$/, "$1");
    u.pathname = path || "/";
    return u.toString();
  } catch {
    return "";
  }
}

function siteOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

async function fetchFeed(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: {
        "user-agent": "Crisp/0.1 (+indie blog discovery; contact in repo)",
        accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*"
      }
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

// index-based so the walk below can step through both strings character by character
const flat = (ch) => (/[a-z0-9]/i.test(ch) ? ch.toLowerCase() : "");

function stripLeadingTitle(title, excerpt) {
  if (!title || !excerpt) return excerpt;
  let head = 0;
  let body = 0;
  while (head < title.length && body < excerpt.length) {
    while (head < title.length && flat(title[head]) === "") head++;
    while (body < excerpt.length && flat(excerpt[body]) === "") body++;
    if (head >= title.length || body >= excerpt.length) break;
    if (flat(title[head]) !== flat(excerpt[body])) return excerpt;
    head++;
    body++;
  }
  if (head < title.length) return excerpt;
  return excerpt.slice(body).replace(/^[\s:–—,.!?'"’“”]+/, "").trim();
}

function parseFeed(xml) {
  const doc = parser.parse(xml);
  const channel = doc.rss?.channel || doc.feed || doc["rdf:RDF"]?.channel;
  if (!channel) throw new Error("not RSS or Atom");
  let items = channel.item || channel.entry || doc["rdf:RDF"]?.item || [];
  if (!Array.isArray(items)) items = items ? [items] : [];
  return items.map((item) => {
    const title = clean(item.title);
    let excerpt = clean(text(item["content:encoded"] || item.content || item.description || item.summary));
    // many feeds start the body with the headline again: drop it so the card is not the title twice
    excerpt = stripLeadingTitle(title, excerpt);
    return { title, url: canonical(linkOf(item)), date: dateOf(item), excerpt: excerpt.slice(0, 320) };
  }).filter((p) => p.title && p.url);
}

async function crawl([url, group], seen) {
  let lastError = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const items = parseFeed(await fetchFeed(url));
      const pages = [];
      for (const item of items.slice(0, PER_FEED)) {
        if (seen.has(item.url)) continue;
        seen.add(item.url);
        pages.push({
          title: item.title.slice(0, 180),
          url: item.url,
          site: siteOf(item.url),
          group,
          date: item.date,
          excerpt: item.excerpt
        });
      }
      return { url, ok: true, count: pages.length, pages };
    } catch (err) {
      lastError = String(err.message || err);
      if (attempt === 1) await new Promise((r) => setTimeout(r, 500));
    }
  }
  return { url, ok: false, count: 0, pages: [], error: lastError };
}

async function pool(tasks, size) {
  const out = new Array(tasks.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(size, tasks.length) }, async () => {
    while (next < tasks.length) {
      const i = next++;
      out[i] = await tasks[i]();
    }
  });
  await Promise.all(workers);
  return out;
}

const seen = new Set();
const results = await pool(FEEDS.map((feed) => () => crawl(feed, seen)), CONCURRENCY);
const pages = results.flatMap((r) => r.pages);
pages.sort((a, b) => Date.parse(b.date || 0) - Date.parse(a.date || 0));

await fs.mkdir("data", { recursive: true });
await fs.writeFile(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), pages }, null, 0));

const failed = results.filter((r) => !r.ok);
console.log(`feeds ok: ${results.length - failed.length}/${FEEDS.length}`);
console.log(`pages: ${pages.length}`);
for (const f of failed) console.log(`FAIL ${f.url} :: ${f.error}`);

// a dead network is not a crawler bug, but a mostly dead one means the stack is stale
if (process.env.CRAWL_STRICT === "1" && failed.length > FEEDS.length / 2) {
  console.error("more than half the feeds failed, refusing to publish");
  process.exit(1);
}
if (pages.length === 0 && process.env.CRAWL_STRICT === "1") {
  console.error("no pages at all, refusing to publish");
  process.exit(1);
}

import fs from "node:fs/promises";
import { pipeline } from "@huggingface/transformers";
import { decodeEntities } from "./entities.mjs";

const SRC = "data/pages.json";
const OUT = "public/data/index.json";
const MAX_PAGES = 1000;
const DIMS = 384;
const BATCH = 32;

function idOf(url) {
  let h = 2166136261;
  for (let i = 0; i < url.length; i++) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function quantize(vector) {
  const bytes = new Uint8Array(DIMS);
  for (let i = 0; i < DIMS; i++) {
    const q = Math.max(-127, Math.min(127, Math.round(vector[i] * 127)));
    bytes[i] = q & 0xff;
  }
  return Buffer.from(bytes).toString("base64");
}

const raw = JSON.parse(await fs.readFile(SRC, "utf8"));

// older crawls left raw entities in titles and excerpts: repair on the way in
for (const page of raw.pages) {
  page.title = decodeEntities(page.title || "");
  page.excerpt = decodeEntities(page.excerpt || "");
}
const seen = new Set();
const source = [];

for (const page of raw.pages) {
  if (seen.has(page.url)) continue;
  seen.add(page.url);
  source.push(page);
  if (source.length >= MAX_PAGES) break;
}

console.log(`embedding ${source.length} pages...`);
const extract = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" });
const pages = [];

for (let start = 0; start < source.length; start += BATCH) {
  const batch = source.slice(start, start + BATCH);
  const texts = batch.map((p) => `${p.title}. ${p.excerpt}`.slice(0, 1200));
  const out = await extract(texts, { pooling: "mean", normalize: true });
  for (let i = 0; i < batch.length; i++) {
    const page = batch[i];
    pages.push({
      i: idOf(page.url),
      u: page.url,
      t: page.title,
      s: page.site,
      g: page.group,
      e: page.excerpt,
      d: page.date || "",
      v: quantize(out[i].data)
    });
  }
  process.stdout.write(`\r${Math.min(start + BATCH, source.length)}/${source.length}`);
}

const TOPIC_TEXT = {
  tech: "technology, software, programming, computers, engineering",
  science: "science, research, space, biology, physics, nature",
  culture: "culture, books, art, history, essays, film",
  ideas: "ideas, philosophy, economics, rationalism, society",
  design: "design, typography, visual art, architecture, craft",
  business: "business, startups, strategy, management, work"
};

const topicOut = await extract(Object.values(TOPIC_TEXT), { pooling: "mean", normalize: true });
const topics = {};
Object.keys(TOPIC_TEXT).forEach((key, i) => { topics[key] = quantize(topicOut[i].data); });

const index = {
  version: 4,
  generatedAt: new Date().toISOString(),
  dims: DIMS,
  topics,
  pages
};

await fs.mkdir("public/data", { recursive: true });
await fs.writeFile(OUT, JSON.stringify(index));

const bytes = (await fs.stat(OUT)).size;
console.log(`\npages: ${pages.length}`);
console.log(`bytes: ${bytes}`);
console.log(`ids unique: ${new Set(pages.map((p) => p.i)).size === pages.length}`);
console.log(`vectors: ${pages.every((p) => p.v.length > 400)}`);

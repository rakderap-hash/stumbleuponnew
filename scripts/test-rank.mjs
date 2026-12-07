import fs from "node:fs/promises";
import { decodeVector, cosine, meanVector, rank } from "../public/rank.js";

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const index = JSON.parse(await fs.readFile("public/data/index.json", "utf8"));
const pages = index.pages.map((p) => ({ ...p, vec: decodeVector(p.v) }));
const rng = mulberry32(42);

const mars = pages.find((p) => /water on mars/i.test(p.t));
const taste = meanVector([mars.vec]);
const first = rank(pages, taste, { rng });
console.log("probe:", mars.t.slice(0, 60));
console.log("pick1:", first.page.g, "|", first.page.t.slice(0, 60), "| sim", cosine(taste, first.page.vec).toFixed(3));

const seen = new Set();
const recent = [];
const groups = {};
let adjacentSameDomain = 0;
let prev = "";
for (let n = 0; n < 30; n++) {
  const pick = rank(pages, taste, { seen, recentDomains: recent, rng });
  if (!pick) break;
  seen.add(pick.page.i);
  groups[pick.page.g] = (groups[pick.page.g] || 0) + 1;
  if (prev === pick.page.s) adjacentSameDomain++;
  prev = pick.page.s;
  recent.push(pick.page.s);
}

console.log("30 picks:", JSON.stringify(groups));
console.log("adjacent same-domain:", adjacentSameDomain);
console.log("empty pool returns:", rank([], taste, { rng }));
console.log("all seen returns:", rank(pages.slice(0, 2), taste, { seen: new Set(pages.slice(0, 2).map((p) => p.i)), rng }));

// almost exhausted: must never return an already-read page
const survivors = pages.slice(0, 3).map((p) => p.i);
const almostSeen = new Set(pages.slice(3).map((p) => p.i));
let leaked = 0;
for (let n = 0; n < 50; n++) {
  const pick = rank(pages, taste, { seen: almostSeen, rng });
  if (!pick || !survivors.includes(pick.page.i)) leaked++;
}
console.log("last-3-unseen leakage over 50 picks:", leaked);

// domain spread: no single site should dominate one session
const session = new Set();
const trail = [];
for (let n = 0; n < 12; n++) {
  const pick = rank(pages, taste, { seen: session, recentDomains: trail, rng });
  if (!pick) break;
  session.add(pick.page.i);
  trail.push(pick.page.s);
}
const perDomain = trail.reduce((acc, d) => ({ ...acc, [d]: (acc[d] || 0) + 1 }), {});
const worst = Math.max(...Object.values(perDomain));
console.log("one session, most pages from a single site:", worst, JSON.stringify(perDomain));

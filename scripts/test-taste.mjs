import fs from "node:fs/promises";
import { decodeVector, cosine, meanVector, rank } from "../public/rank.js";
import { updateTaste, tasteFromTopics } from "../public/taste.js";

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
const rng = () => 0.5;

const science = pages.filter((p) => p.g === "science");
let taste = null;
const liked = science.slice(0, 5);
for (const page of liked) taste = updateTaste(taste, page.vec, 1);

console.log("liked 5 science pages");
console.log("cosine(taste, liked centroid):", cosine(taste, meanVector(liked.map((p) => p.vec))).toFixed(3));

const seen = new Set(liked.map((p) => p.i));
const groups = {};
for (let n = 0; n < 20; n++) {
  const pick = rank(pages, taste, { seen, rng });
  seen.add(pick.page.i);
  groups[pick.page.g] = (groups[pick.page.g] || 0) + 1;
}
console.log("20 picks:", JSON.stringify(groups));

const tech = pages.find((p) => p.g === "tech");
const before = cosine(taste, tech.vec);
let down = taste;
for (let n = 0; n < 5; n++) down = updateTaste(down, tech.vec, -1);
const after = cosine(down, tech.vec);
console.log("cosine to tech page before/after 5 downvotes:", before.toFixed(3), after.toFixed(3));

const chip = tasteFromTopics(index.topics, ["science"]);
const chipPick = rank(pages, chip, { rng });
console.log("science chip pick:", chipPick.page.g, "|", chipPick.page.t.slice(0, 60));

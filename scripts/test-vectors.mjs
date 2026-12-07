import fs from "node:fs/promises";

const index = JSON.parse(await fs.readFile("public/data/index.json", "utf8"));
const pages = index.pages.map((p) => ({ ...p, vec: Int8Array.from(Buffer.from(p.v, "base64")) }));

function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum / (127 * 127);
}

let same = 0, sameN = 0, diff = 0, diffN = 0;
for (let i = 0; i < pages.length; i++) {
  for (let j = i + 1; j < pages.length; j++) {
    const s = dot(pages[i].vec, pages[j].vec);
    if (pages[i].g === pages[j].g) { same += s; sameN++; } else { diff += s; diffN++; }
  }
}
console.log("same-group cosine:", (same / sameN).toFixed(3), "pairs:", sameN);
console.log("diff-group cosine:", (diff / diffN).toFixed(3), "pairs:", diffN);

const probe = pages.find((p) => p.g === "science") || pages[0];
const ranked = pages
  .filter((p) => p !== probe)
  .map((p) => ({ ...p, score: dot(probe.vec, p.vec) }))
  .sort((a, b) => b.score - a.score)
  .slice(0, 3);
console.log("probe:", probe.g, "|", probe.t.slice(0, 70));
for (const r of ranked) console.log(" ", r.score.toFixed(3), r.g, "|", r.t.slice(0, 60));

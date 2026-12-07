export function decodeVector(base64) {
  const raw = atob(base64);
  const out = new Int8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = (raw.charCodeAt(i) << 24) >> 24;
  return out;
}

export function cosine(a, b) {
  let sum = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return sum / (Math.sqrt(normA * normB) || 1);
}

export function meanVector(vectors) {
  const dims = vectors[0].length;
  const out = new Float32Array(dims);
  for (const vec of vectors) for (let i = 0; i < dims; i++) out[i] += vec[i] / 127;
  let norm = 0;
  for (let i = 0; i < dims; i++) norm += out[i] * out[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < dims; i++) out[i] /= norm;
  return out;
}

export function rank(pages, taste, options = {}) {
  const seen = options.seen || new Set();
  const recentDomains = options.recentDomains || [];
  const domainScores = options.domainScores || {};
  const rng = options.rng || Math.random;
  const last = new Set(recentDomains.slice(-4));

  const scored = [];
  for (const page of pages) {
    const site = domainScores[page.s] ?? 0.5;
    const score = cosine(taste, page.vec) * 0.92 + (site - 0.5) * 0.05 + rng() * 0.03;
    scored.push({ page, score, seen: seen.has(page.i) });
  }

  // unseen pages first, already-read pages only as a last resort so the button never dead-ends
  const opened = scored.filter((item) => !item.seen);
  if (!opened.length) return null;

  opened.sort((a, b) => b.score - a.score);
  const fresh = opened.filter((item) => !last.has(item.page.s));
  const pool = fresh.length ? fresh : opened;

  if (rng() < 0.12) {
    const top = pool.slice(0, Math.min(30, pool.length));
    return { page: top[Math.floor(rng() * top.length)].page, score: 0 };
  }
  return { page: pool[0].page, score: pool[0].score };
}

function decode(base64) {
  const raw = atob(base64);
  const out = new Int8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = (raw.charCodeAt(i) << 24) >> 24;
  return out;
}

function toFloat(vec) {
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / 127;
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += out[i] * out[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < vec.length; i++) out[i] /= norm;
  return out;
}

export function normalize(vec) {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
  return out;
}

export function updateTaste(taste, vec, direction) {
  const page = toFloat(vec);
  if (!taste) {
    const fresh = new Float32Array(page.length);
    for (let i = 0; i < page.length; i++) fresh[i] = page[i] * direction;
    return normalize(fresh);
  }
  // decay on steps, not votes: the first few votes move taste, later ones refine it.
  const next = new Float32Array(taste.length);
  for (let i = 0; i < taste.length; i++) next[i] = taste[i] * 0.9 + page[i] * direction * 0.1;
  return normalize(next);
}

// cold start: neutral baseline is the average of the whole corpus, so an empty taste
// behaves like "surprise me" instead of zeroing every similarity score.
export function corpusTone(vectors) {
  if (!vectors.length) return null;
  const dims = vectors[0].length;
  const out = new Float32Array(dims);
  for (const vec of vectors) for (let i = 0; i < dims; i++) out[i] += vec[i] / 127;
  return normalize(out);
}

export function tasteFromTopics(topics, keys) {
  const vectors = keys.map((key) => toFloat(decode(topics[key])));
  const dims = vectors[0].length;
  const out = new Float32Array(dims);
  for (const vec of vectors) {
    for (let i = 0; i < dims; i++) out[i] += vec[i];
  }
  return normalize(out);
}

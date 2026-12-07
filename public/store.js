const KEY = "detour.taste.v1";
const SCALE = 127;
const MAX_SEEN = 5000;

function storage() {
  try {
    const probe = "__detour_probe__";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return null;
  }
}

export function loadProfile(dims) {
  const empty = { taste: null, seen: [], domains: {}, votes: 0 };
  const box = storage();
  if (!box) return empty;
  try {
    const raw = JSON.parse(box.getItem(KEY) || "null");
    if (!raw || raw.v !== 1) return empty;
    let taste = null;
    if (raw.t && raw.t.length) {
      const bytes = atob(raw.t);
      taste = new Float32Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) taste[i] = ((bytes.charCodeAt(i) << 24) >> 24) / SCALE;
      if (taste.length !== dims) taste = null;
    }
    return {
      taste,
      seen: Array.isArray(raw.seen) ? raw.seen.slice(-MAX_SEEN) : [],
      domains: raw.domains && typeof raw.domains === "object" ? raw.domains : {},
      votes: Number(raw.votes) || 0
    };
  } catch {
    return empty;
  }
}

export function saveProfile(profile) {
  const box = storage();
  if (!box) return false;
  try {
    let taste = null;
    if (profile.taste) {
      const bytes = new Uint8Array(profile.taste.length);
      for (let i = 0; i < profile.taste.length; i++) {
        const q = Math.max(-127, Math.min(127, Math.round(profile.taste[i] * SCALE)));
        bytes[i] = q & 0xff;
      }
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      taste = btoa(binary);
    }
    box.setItem(KEY, JSON.stringify({
      v: 1,
      t: taste,
      seen: profile.seen.slice(-MAX_SEEN),
      domains: profile.domains,
      votes: profile.votes
    }));
    return true;
  } catch {
    return false;
  }
}

export function bumpDomain(domains, site, direction) {
  const next = { ...domains };
  next[site] = Math.max(-3, Math.min(3, (next[site] || 0) + direction));
  return next;
}

export function clearProfile() {
  const box = storage();
  if (box) box.removeItem(KEY);
}

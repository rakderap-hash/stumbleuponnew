import { decodeVector, rank } from "./rank.js";
import { updateTaste, corpusTone } from "./taste.js";
import { loadProfile, saveProfile, bumpDomain, clearProfile } from "./store.js";

const SESSION = 12;
const $ = (id) => document.getElementById(id);

const state = {
  pages: [],
  dims: 384,
  tone: null,
  taste: null,
  seen: new Set(),
  recent: [],
  domains: {},
  votes: 0,
  count: 0,
  current: null,
  voted: false,
  ended: false
};

function save() {
  const ok = saveProfile({ taste: state.taste, seen: [...state.seen], domains: state.domains, votes: state.votes });
  if (!ok) storeFailed();
}

function nextPick() {
  if (state.count >= SESSION) return null;
  const options = { seen: state.seen, recentDomains: state.recent, domainScores: state.domains };
  const taste = state.taste || state.tone;
  // taste exhausted -> fall back to tone only -> fall back to anything unseen. never repeat a page.
  return (
    rank(state.pages, taste, options) ||
    (state.taste ? rank(state.pages, state.tone, options) : null) ||
    rank(state.pages, new Float32Array(state.dims), options)
  );
}

function storeFailed() {
  const note = $("note");
  if (!note || !note.hidden) return;
  note.textContent = "Votes will not be remembered in this browser.";
  note.hidden = false;
}

function paintProgress() {
  const ticks = $("progress").children;
  for (let i = 0; i < ticks.length; i++) ticks[i].classList.toggle("on", i < state.count);
}

function render(pick) {
  if (!pick) { end(); return; }
  const page = pick.page;
  state.current = page;
  state.voted = false;
  state.seen.add(page.i);
  state.recent.push(page.s);
  state.count++;
  save();

  $("link").textContent = page.t;
  $("link").href = page.u;
  $("excerpt").textContent = page.e;
  $("group").textContent = page.g;
  $("site").textContent = page.s;
  $("read").href = page.u;
  $("count").textContent = String(state.count).padStart(2, "0");
  $("up").setAttribute("aria-pressed", "false");
  $("down").setAttribute("aria-pressed", "false");
  document.title = page.t + " — detour";
  paintProgress();
  window.scrollTo(0, 0);
}

function end() {
  state.ended = true;
  $("page").classList.add("ended");
  $("link").textContent = "That’s twelve.";
  $("link").removeAttribute("href");
  $("excerpt").textContent = "You reached the end of this detour. Start over, or come back tomorrow for a fresh stack.";
  $("count").textContent = "12";
  $("next").innerHTML = 'Start over <span class="key">Space</span>';
  paintProgress();
}

function restart() {
  state.ended = false;
  state.count = 0;
  state.recent = [];
  $("page").classList.remove("ended");
  $("next").innerHTML = 'Next <span class="key">Space</span>';
  if (!state.pages.length) return;
  const pick = nextPick();
  if (pick) render(pick);
  else renderEmpty();
}

function renderEmpty() {
  // whole pool already read: keep the footer honest instead of a fake page
  state.ended = true;
  state.current = null;
  $("page").classList.add("ended");
  $("link").textContent = "You’ve read everything here.";
  $("link").removeAttribute("href");
  $("excerpt").textContent = "Come back tomorrow. The crawler refills the stack every morning.";
  $("next").innerHTML = 'Start over <span class="key">Space</span>';
}

function advance() {
  if (!state.pages.length) return;
  if (state.ended) restart();
  else {
    const pick = nextPick();
    if (pick) render(pick);
    else renderEmpty();
  }
}

function vote(direction) {
  if (!state.current || state.voted) return;
  state.voted = true;
  state.taste = updateTaste(state.taste, state.current.vec, direction);
  state.domains = bumpDomain(state.domains, state.current.s, direction);
  state.votes++;
  save();
  $("up").setAttribute("aria-pressed", String(direction > 0));
  $("down").setAttribute("aria-pressed", String(direction < 0));
}

// ?go opens the first page straight away instead of showing the card,
// so a bookmark or an extension click lands on an actual site in one tap.
const GO = new URLSearchParams(location.search).has("go");

async function boot() {
  try {
    const res = await fetch("data/index.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const index = await res.json();
    if (!index.pages?.length) throw new Error("empty index");
    state.dims = index.dims;
    state.pages = index.pages.map((page) => ({ ...page, vec: decodeVector(page.v) }));
    $("page").classList.remove("dead");
    $("next").disabled = false;
    $("up").disabled = false;
    $("down").disabled = false;

    const profile = loadProfile(state.dims);
    state.taste = profile.taste;
    state.seen = new Set(profile.seen);
    state.domains = profile.domains;
    state.votes = profile.votes;

    state.tone = corpusTone(state.pages.map((page) => page.vec)) || new Float32Array(state.dims);

    const pick = nextPick();
    if (GO && pick) {
      location.replace(pick.page.u);
      return;
    }
    render(pick);
  } catch (error) {
    $("page").classList.add("dead");
    $("link").textContent = "Nothing to read yet.";
    $("link").removeAttribute("href");
    $("excerpt").textContent = "The index did not load. Run the crawler, then reload this page.";
    $("next").disabled = true;
    $("up").disabled = true;
    $("down").disabled = true;
    console.error(error);
  }
}

$("next").addEventListener("click", advance);
$("up").addEventListener("click", () => vote(1));
$("down").addEventListener("click", () => vote(-1));

function blur(button) {
  // keep keys on the document: a clicked button must not swallow the space bar
  button.blur();
}

for (const id of ["next", "up", "down"]) $(id).addEventListener("click", (event) => blur(event.currentTarget));

const KEYS = {
  advance: ["Space", "ArrowRight", "Enter"],
  like: ["ArrowUp"],
  dislike: ["ArrowDown"],
  open: ["KeyO"]
};

document.addEventListener("keydown", (event) => {
  if (event.target !== document.body) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  if (KEYS.advance.includes(event.code)) {
    event.preventDefault();
    advance();
  } else if (KEYS.like.includes(event.code)) {
    event.preventDefault();
    vote(1);
  } else if (KEYS.dislike.includes(event.code)) {
    event.preventDefault();
    vote(-1);
  } else if (KEYS.open.includes(event.code) && state.current && !state.ended) {
    event.preventDefault();
    window.open(state.current.u, "_blank", "noopener");
  }
});

window.detour = {
  reset({ keepHistory = false } = {}) {
    const history = keepHistory ? [...state.seen] : [];
    clearProfile();
    state.taste = null;
    state.seen = new Set(history);
    state.domains = {};
    state.votes = 0;
    state.count = 0;
    state.recent = [];
    state.ended = false;
    $("page").classList.remove("ended");
    $("next").innerHTML = 'Next <span class="key">Space</span>';
    if (state.pages.length) render(nextPick());
  },
  snapshot() {
    return {
      votes: state.votes,
      seen: state.seen.size,
      hasTaste: Boolean(state.taste),
      domains: state.domains,
      current: state.current?.u || null
    };
  },
  boot
};

boot();

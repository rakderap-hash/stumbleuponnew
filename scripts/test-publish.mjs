import fs from "node:fs/promises";
import path from "node:path";

const root = "public";
const required = ["index.html", "styles.css", "app.js", "rank.js", "taste.js", "store.js", "data/index.json"];

let failures = 0;
const check = (label, ok) => {
  if (!ok) failures++;
  console.log(ok ? "ok  " : "FAIL", label);
};

for (const file of required) {
  try {
    await fs.access(path.join(root, file));
    check("exists " + file, true);
  } catch {
    check("exists " + file, false);
  }
}

const index = JSON.parse(await fs.readFile(path.join(root, "data/index.json"), "utf8"));
check("index has pages", index.pages.length > 40);
check("index dims is 384", index.dims === 384);
check("pages carry vector", index.pages.every((p) => typeof p.v === "string" && p.v.length > 0));
check("pages carry https url", index.pages.every((p) => /^https?:\/\//.test(p.u)));
check("pages carry title", index.pages.every((p) => p.t && p.t.length > 3));
check("pages carry site", index.pages.every((p) => p.s && p.s.length > 2));
check("no duplicate ids", new Set(index.pages.map((p) => p.i)).size === index.pages.length);
const text = index.pages.map((p) => p.t + " " + p.e).join(" ");
check("no raw html entities", !/&#x?[0-9a-f]+;|&(amp|lt|gt|quot|rsquo|nbsp);/i.test(text));
check("no leftover tags", !/<[a-z/][^>]*>/i.test(text));
check("no doubled spaces", index.pages.every((p) => !/  /.test(p.t + p.e)));
const squash = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "");
check("excerpts do not repeat the title", !index.pages.some((p) => squash(p.e).startsWith(squash(p.t).slice(0, 24))));
check("no duplicate urls", new Set(index.pages.map((p) => p.u)).size === index.pages.length);

const html = await fs.readFile(path.join(root, "index.html"), "utf8");
check("html references app.js", html.includes('src="app.js"'));
check("html has a single h1", (html.match(/<h1/g) || []).length === 1);
check("html has meta description", html.includes('name="description"'));
check("stylesheet is relative", html.includes('href="styles.css"'));

const css = await fs.readFile(path.join(root, "styles.css"), "utf8");
check("css has no gradients", !/linear-gradient|radial-gradient/.test(css));
check("css has dark mode", css.includes("prefers-color-scheme: dark"));
check("css has reduced motion", css.includes("prefers-reduced-motion"));

const app = await fs.readFile(path.join(root, "app.js"), "utf8");
check("app fetches relative index", app.includes('fetch("data/index.json"'));
check("app has no absolute paths", !app.includes('"/data/'));
check("session length is 12", app.includes("const SESSION = 12"));
check("app supports one-click mode", app.includes('has("go")'));

const manifest = JSON.parse(await fs.readFile("extension/manifest.json", "utf8"));
check("extension is manifest v3", manifest.manifest_version === 3);
check("extension needs no permissions", (manifest.permissions || []).length === 0);
check("extension popup links to ?go", (await fs.readFile("extension/popup.html", "utf8")).includes("?go"));

console.log(failures ? "\n" + failures + " check(s) failed" : "\nall checks passed");
process.exit(failures ? 1 : 0);

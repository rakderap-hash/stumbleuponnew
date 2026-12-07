import { spawn } from "node:child_process";
import fs from "node:fs/promises";

const indexPath = "public/data/index.json";

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

if (!(await exists(indexPath))) {
  console.log("no index yet, running the crawler...");
  await run("node", ["scripts/crawl.mjs"]);
  await run("node", ["scripts/build-index.mjs"]);
}

console.log("serving on http://localhost:4173 (ctrl+c to stop)");
const server = spawn("node", ["serve.mjs"], { stdio: "inherit" });

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: "inherit" });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(cmd + " exited " + code))));
  });
}

process.on("SIGINT", () => {
  server.kill("SIGINT");
  process.exit(0);
});

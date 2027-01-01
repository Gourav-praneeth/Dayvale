// Never start a configured pilot from a verification command.
import { spawnSync, spawn, execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { copyFile, cp, mkdtemp, rm, readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { preview } from "vite";
import { workerKeys } from "../src/contracts/environment.ts";

for (const key of [
  ...workerKeys,
  "DATABASE_URL_UNPOOLED",
  "TEST_WORKER",
  ...Object.keys(process.env).filter((k) => k.startsWith("VITE_")),
])
  delete process.env[key];
process.env.VITE_NEON_AUTH_URL = "";
process.env.WRANGLER_SEND_METRICS = "false";
process.env.WRANGLER_LOG_PATH = join(tmpdir(), "dayvale-worker-build.log");
function run(...args) {
  const result = spawnSync("npm", args, { stdio: "inherit" });
  if (result.status !== 0)
    throw result.error || Error(args.join(" ") + " failed");
}
async function browser(file, env = process.env) {
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ["tests/" + file + ".mjs"],
    { timeout: 120000, env },
  );
  console.log(stdout.trim());
}
async function pages() {
  // Stage the compiled Functions router outside the checkout so Wrangler
  // cannot load .dev.vars, .env.local or a linked project configuration.
  const dir = await mkdtemp(join(tmpdir(), "dayvale-pages-"));
  let child;
  try {
    await cp("dist", join(dir, "dist"), { recursive: true });
    await copyFile(".wrangler/build/index.js", join(dir, "dist/_worker.js"));
    const config = JSON.parse(await readFile("wrangler.jsonc", "utf8"));
    child = spawn(
      process.execPath,
      [
        resolve("node_modules/wrangler/bin/wrangler.js"),
        "pages",
        "dev",
        "dist",
        "--compatibility-date",
        config.compatibility_date,
        "--compatibility-flags",
        ...config.compatibility_flags,
        "--ip",
        "127.0.0.1",
        "--port",
        "4173",
      ],
      {
        cwd: dir,
        stdio: "inherit",
        env: {
          PATH: process.env.PATH,
          HOME: dir,
          WRANGLER_SEND_METRICS: "false",
          CI: "true",
        },
      },
    );
    for (let i = 0; i < 120 && child.exitCode === null; i++) {
      const res = await fetch("http://127.0.0.1:4173/api/read", {
        method: "POST",
        signal: AbortSignal.timeout(1000),
      }).catch(() => null);
      if (
        res?.status === 401 &&
        (await res.json()).message === "Sign in to sync."
      )
        return await browser("browser", { ...process.env, TEST_WORKER: "1" });
      await delay(250);
    }
    throw Error("Local Pages router did not become ready on port 4173");
  } finally {
    if (child && child.exitCode === null) {
      const stopped = new Promise((done) => child.once("exit", done));
      child.kill();
      await stopped;
    }
    await rm(dir, { recursive: true, force: true });
  }
}
const mode = process.argv[2] ?? "all";
if (mode === "all") {
  run("run", "format:check");
  run("run", "lint");
  run("test");
}
run("run", "build");
if (mode === "pages" || mode === "all") run("run", "worker:build");
if (mode === "pages") await pages();
if (mode === "browser" || mode === "all") {
  const app = await preview({
    envDir: false,
    preview: { host: "127.0.0.1", port: 4173, strictPort: true },
  });
  try {
    for (const test of ["planning", "recovery", "browser"]) await browser(test);
  } finally {
    await app.close();
  }
}
if (mode === "all") await browser("sync");

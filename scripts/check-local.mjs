// Build only a local app. No migrations, credentials or provider endpoints.
import { spawnSync } from "node:child_process";
import { preview } from "vite";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.VITE_NEON_AUTH_URL = "";
process.env.WRANGLER_SEND_METRICS = "false";
process.env.WRANGLER_LOG_PATH = join(tmpdir(), "dayvale-worker-build.log");
delete process.env.TEST_WORKER;
function run(command, ...args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0)
    throw result.error || Error(args.join(" ") + " failed");
}
run("npm", "test");
run("npm", "run", "build");
run("npm", "run", "worker:build");
const app = await preview({
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
});
try {
  // Keep Vite's event loop available to serve browser requests.
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  for (const file of [
    "tests/planning.mjs",
    "tests/recovery.mjs",
    "tests/browser.mjs",
  ]) {
    const { stdout } = await promisify(execFile)(process.execPath, [file], {
      timeout: 90000,
    });
    console.log(stdout.trim());
  }
} finally {
  await app.close();
}
run(process.execPath, "tests/sync.mjs");

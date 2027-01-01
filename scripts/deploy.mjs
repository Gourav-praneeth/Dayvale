import { deploymentSettings } from "../src/contracts/environment.ts";
// Build the public bundle with the branch's public Auth URL only.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const env = { ...parseEnv(readFileSync(".env.local", "utf8")), ...process.env };
const { name, publicUrl, secrets } = deploymentSettings(env);
function run(cmd, args, input) {
  const result = spawnSync(cmd, args, {
    env: { ...process.env, VITE_NEON_AUTH_URL: publicUrl },
    input,
    stdio: [input ? "pipe" : "inherit", "inherit", "inherit"],
  });
  if (result.status !== 0) process.exit(result.status || 1);
}
run("npm", ["run", "build"]);
run("npm", ["run", "worker:build"]);
if (!process.argv.includes("--publish")) {
  console.log("Cloud build passed. No secrets uploaded or deployment created.");
} else {
  run(
    "wrangler",
    ["pages", "secret", "bulk", "--project-name", name],
    JSON.stringify(secrets),
  );
  run("wrangler", [
    "pages",
    "deploy",
    "dist",
    "--project-name",
    name,
    "--branch",
    "main",
  ]);
}

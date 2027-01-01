// Build the public bundle with the branch's public Auth URL only.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const env = { ...parseEnv(readFileSync(".env.local", "utf8")), ...process.env };
const names = [
  "DATABASE_URL",
  "NEON_AUTH_BASE_URL",
  "NEON_AUTH_JWKS_URL",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_ENDPOINT_URL_S3",
  "AWS_REGION",
];
for (const k of names) if (!env[k]) throw Error("Missing " + k);
const auth = new URL(env.NEON_AUTH_BASE_URL);
if (
  auth.protocol !== "https:" ||
  auth.username ||
  auth.password ||
  auth.search ||
  auth.hash ||
  !/(\.neon\.tech|\.neon\.build)$/.test(auth.hostname)
)
  throw Error("Check the public Neon Auth URL");
if (
  !["us-east-2", "us-east-1", "eu-central-1", "ap-southeast-1"].includes(
    env.AWS_REGION,
  )
)
  throw Error("Verify Object Storage support for this region first");
const name = env.DAYVALE_PAGES_PROJECT || "dayvale";
function run(cmd, args, input) {
  const result = spawnSync(cmd, args, {
    env: { ...process.env, VITE_NEON_AUTH_URL: env.NEON_AUTH_BASE_URL },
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
    JSON.stringify(Object.fromEntries(names.map((k) => [k, env[k]]))),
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

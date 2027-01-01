export const workerKeys = [
  "DATABASE_URL",
  "NEON_AUTH_BASE_URL",
  "NEON_AUTH_JWKS_URL",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_ENDPOINT_URL_S3",
  "AWS_REGION",
] as const;
export type WorkerEnv = Record<(typeof workerKeys)[number], string>;
export function deploymentSettings(env: Record<string, string | undefined>) {
  for (const key of workerKeys)
    if (!env[key]?.trim()) throw Error("Missing " + key);
  const values = env as WorkerEnv;
  for (const key of [
    "NEON_AUTH_BASE_URL",
    "NEON_AUTH_JWKS_URL",
    "AWS_ENDPOINT_URL_S3",
  ] as const) {
    const url = URL.parse(values[key]);
    if (
      !url ||
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (key === "NEON_AUTH_BASE_URL" &&
        !/\.neon\.(tech|build)$/.test(url.hostname))
    )
      throw Error("Check " + key);
  }
  if (
    !["us-east-2", "us-east-1", "eu-central-1", "ap-southeast-1"].includes(
      values.AWS_REGION,
    )
  )
    throw Error("Verify Object Storage support for this region first");
  return {
    name: env.DAYVALE_PAGES_PROJECT || "dayvale",
    publicUrl: values.NEON_AUTH_BASE_URL,
    secrets: Object.fromEntries(workerKeys.map((k) => [k, values[k]])),
  };
}

import { createRemoteJWKSet, jwtVerify } from "jose";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { AwsClient } from "aws4fetch";
import { planner, Problem, type Files } from "./planner.ts";
export type Env = {
  DATABASE_URL: string;
  NEON_AUTH_BASE_URL: string;
  NEON_AUTH_JWKS_URL: string;
  AWS_ACCESS_KEY_ID: string;
  AWS_SECRET_ACCESS_KEY: string;
  AWS_ENDPOINT_URL_S3: string;
  AWS_REGION: string;
};
export function storage(env: Env): Files {
  const request = async (
    path: string,
    method: string,
    body?: Uint8Array<ArrayBuffer>,
  ) => {
    if (
      !env.AWS_ACCESS_KEY_ID ||
      !env.AWS_SECRET_ACCESS_KEY ||
      !env.AWS_ENDPOINT_URL_S3 ||
      !env.AWS_REGION
    )
      throw new Problem(503, "Private storage is not configured.");
    const client = new AwsClient({
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      service: "s3",
      region: env.AWS_REGION,
      retries: 1,
    });
    const response = await client.fetch(
      env.AWS_ENDPOINT_URL_S3.replace(/\/$/, "") + "/dayvale-goals/" + path,
      { method, body, headers: body ? { "Content-Type": "image/jpeg" } : {} },
    );
    if (!response.ok)
      throw new Problem(502, "Private image storage unavailable. Retry sync.");
    return response;
  };
  return {
    async put(path, image) {
      let bytes: Uint8Array<ArrayBuffer>;
      try {
        bytes = Uint8Array.from(atob(image.split(",")[1]), (x) =>
          x.charCodeAt(0),
        );
      } catch {
        throw new Problem(400, "Invalid JPEG");
      }
      if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)
        throw new Problem(400, "Invalid JPEG");
      await request(path, "PUT", bytes);
    },
    async get(path) {
      const bytes = new Uint8Array(
        await (await request(path, "GET")).arrayBuffer(),
      );
      let data = "";
      for (let i = 0; i < bytes.length; i += 8192)
        data += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return "data:image/jpeg;base64," + btoa(data);
    },
    async remove(path) {
      await request(path, "DELETE");
    },
  };
}
const sets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
export async function handle(request: Request, env: Env) {
  const path = new URL(request.url).pathname;
  if (request.method !== "POST" || !/^\/api\/(read|write|share)$/.test(path))
    return json({ message: "Unknown endpoint" }, 404);
  const auth = request.headers.get("Authorization");
  if (!auth?.startsWith("Bearer "))
    return json({ message: "Sign in to sync." }, 401);
  if (!env.NEON_AUTH_JWKS_URL || !env.NEON_AUTH_BASE_URL || !env.DATABASE_URL)
    return json({ message: "Cloud setup incomplete." }, 503);
  let me;
  try {
    const url = env.NEON_AUTH_JWKS_URL;
    if (!sets.has(url)) sets.set(url, createRemoteJWKSet(new URL(url)));
    const { payload } = await jwtVerify(auth.slice(7), sets.get(url)!, {
      issuer: new URL(env.NEON_AUTH_BASE_URL).origin,
      algorithms: ["EdDSA"],
      requiredClaims: ["sub", "exp"],
    });
    me = payload.sub;
    if (!me || me !== request.headers.get("X-Dayvale-Account")) throw Error();
  } catch {
    return json({ message: "Sign in again to resume sync." }, 401);
  }
  if (!request.headers.get("Content-Type")?.startsWith("application/json"))
    return json({ message: "JSON required" }, 415);
  if (Number(request.headers.get("Content-Length")) > 1500000)
    return json({ message: "Use a smaller image." }, 413);
  const text = await request.text();
  if (text.length > 1500000) return json({ message: "Entry too large." }, 413);
  let input;
  try {
    input = JSON.parse(text);
  } catch {
    return json({ message: "Invalid JSON" }, 400);
  }
  const pool = new Pool({ connectionString: env.DATABASE_URL, max: 1 });
  try {
    return json(
      await planner(drizzle(pool), storage(env), me, path.slice(5), input),
    );
  } catch (e) {
    if (e instanceof Problem) return json({ message: e.message }, e.status);
    return json({ message: "Unable to sync. Retry in a moment." }, 503);
  } finally {
    await pool.end();
  }
}

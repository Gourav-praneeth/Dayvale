# Environment and configuration

Use [.env.example](../.env.example) as a names-only template. No file or provider login is required for local checks. Never print real values. The public build can expose VITE_ variables.

| Variable              | Scope               | Purpose                                                              |
| --------------------- | ------------------- | -------------------------------------------------------------------- |
| VITE_NEON_AUTH_URL    | Optional browser    | Set only for a configured Auth build. Empty selects local mode.      |
| DATABASE_URL_UNPOOLED | Admin               | Direct connection for migration and member approval.                 |
| DAYVALE_PAGES_PROJECT | Optional deployment | Target override. Defaults to dayvale.                                |
| DATABASE_URL          | Worker              | Pooled runtime connection.                                           |
| NEON_AUTH_BASE_URL    | Worker              | Auth endpoint and source of the public URL in the deployment script. |
| NEON_AUTH_JWKS_URL    | Worker              | Public key lookup for signature verification.                        |
| AWS_ENDPOINT_URL_S3   | Worker              | Branch storage endpoint.                                             |
| AWS_ACCESS_KEY_ID     | Worker              | Storage credential ID.                                               |
| AWS_SECRET_ACCESS_KEY | Worker              | Storage credential secret.                                           |
| AWS_REGION            | Worker              | Region validated by the deployment script.                           |

## Mode selection

- Local builds and checks remove inherited VITE_ settings, force an empty Auth URL and disable Vite environment file loading for that build. Ordinary dev and build commands can load configured values. Keep onboarding local with npm run build:local.
- The sync test sets a synthetic URL and intercepts requests in Chrome. The Pages check uses a temporary directory with the compiled router. TEST_WORKER enables its unauthenticated route assertion. WRANGLER_LOG_PATH and WRANGLER_SEND_METRICS are internal runner settings.
- Authorized cloud checks and publishing read .env.local and let process environment values override it. The public URL is derived from NEON_AUTH_BASE_URL. Only the seven Worker keys in [environment.ts](../src/contracts/environment.ts) are selected for upload. The direct admin URL stays out.
- Keep .dev.vars private for configured local Worker development. Use separate staging and production branches, storage, Auth origins and deployment targets. Check the effective target before any change. See [deployment](DEPLOYMENT.md).

Update the allowlist, template and tests together when configuration changes. Never use a real token as a test value.

# Vessel on Google Cloud Run

Reference deployment and diagnostic demo showing how to host [Vessel](https://vesseljs.com/) (`vessel-react` `0.2.0-alpha.19`) on **Google Cloud Run** across all three supported runtime modes:

1. **Blood + Node.js 22** (default regular server — [Dockerfile](./Dockerfile))
2. **Direct Node.js 22** (`--engine node` — same [Dockerfile](./Dockerfile), zero rebuild)
3. **Standalone executable** (Blood + embedded V8, no Node.js at runtime — [Dockerfile.standalone](./Dockerfile.standalone))

## Quick Deploy to Cloud Run

Make sure you're authenticated with `gcloud` and have a default project set (`gcloud config set project <PROJECT_ID>`).

### Option A: One-command script (sets `VESSEL_ORIGIN` automatically)

Cloud Run service URLs follow a deterministic format (`https://<service>-<project-number>.<region>.run.app`), so [`deploy.sh`](./deploy.sh) pre-computes `VESSEL_ORIGIN` on the very first deploy:

```sh
# Blood + Node.js 22 (default)
./deploy.sh blood

# Direct Node.js 22 (--engine node, single process)
./deploy.sh node

# Experimental standalone binary (Blood + embedded V8)
./deploy.sh standalone
```

Override defaults with environment variables:

```sh
SERVICE=my-vessel-app REGION=us-central1 ./deploy.sh node
```

### Option B: Direct `gcloud run deploy --source .`

```sh
PROJECT_ID=$(gcloud config get-value project)
PROJECT_NUM=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
SERVICE=vessel-cloud-run
REGION=us-central1

gcloud run deploy "$SERVICE" \
  --source . \
  --region "$REGION" \
  --allow-unauthenticated \
  --set-env-vars "VESSEL_ACCESS_LOG=json,VESSEL_ORIGIN=https://${SERVICE}-${PROJECT_NUM}.${REGION}.run.app"
```

To run `--engine node` with the same image, add `--args="--engine,node"`.

---

## Choosing a Vessel Mode on Cloud Run

Measured on Cloud Run (`us-central1`, 1 vCPU, 512 MiB, `vessel-react@0.2.0-alpha.19`):

| Mode | Container Size | Cold Start (scale-from-zero) | Warm SSR `/` (`Server-Timing`) | Structured JSON Logs | Full Vessel Features |
| --- | --- | --- | --- | --- | --- |
| **Blood + Node 22** | `404 MB` | `~811 ms` | `1.2–1.7 ms` handler (+`~1 ms` `ingress` IPC) | Yes (`VESSEL_ACCESS_LOG=json`) | Yes |
| **Direct Node (`--engine node`)** | `404 MB` | similar to Blood+Node | **`1.2–1.5 ms`** handler (no IPC hop) | Yes (`VESSEL_ACCESS_LOG=json`) | Yes (+64 MiB body / 60 min timeout) |
| **Standalone (Blood + V8)** | **`189 MB`** | **`~399 ms`** | `1.5–1.6 ms` handler | No | Subset (no catch-all, streaming, `onShutdown`, multipart, redirects, or Node-only APIs) |

**Practical recommendation for Cloud Run today:**
- Use **`--engine node`** for full-featured apps: Google Frontend (GFE) already handles TLS, HTTP/2 & HTTP/3, and buffering, so skipping the Blood→Node Unix socket hop simplifies the container to a single process and unlocks higher body/timeout limits (`VESSEL_MAX_BODY_BYTES` up to 64 MiB, `VESSEL_REQUEST_TIMEOUT_MS` up to `3600000` ms) matching Cloud Run's limits.
- Use **Blood + Node 22** if you serve lots of static/public assets directly from the container and want Blood's native static handler.
- Use **`--standalone`** if cold-start speed (~400 ms) and minimal container size (~189 MB on `debian:bookworm-slim`) matter most and your app stays within Vessel's standalone API subset.

---

## Cloud Run Hosting Details & Gotchas

### 1. Port binding & writable `.vessel/`
- Vessel reads Cloud Run's `PORT` env var automatically (`8080`) when `--port` is not passed, and binds externally with `--host 0.0.0.0`.
- For Blood + Node, Vessel pins a private view of `.vessel/build/` and opens a Unix socket inside `.vessel/` at startup. In [Dockerfile](./Dockerfile), `.vessel` is pre-created and `chown`ed to non-root `65532:65532`, which works cleanly on Cloud Run's writable in-memory overlay rootfs.

### 2. `VESSEL_ORIGIN` is required for `action()` forms
- Vessel intentionally strips `X-Forwarded-Proto` and other forwarding headers. Without `VESSEL_ORIGIN`, `new URL(request.url).origin` resolves to `http://...run.app`, causing browser `POST` requests (with `Origin: https://...run.app`) to fail with **HTTP 403**.
- Set `VESSEL_ORIGIN` to your canonical HTTPS URL (e.g., your custom domain or deterministic `https://<service>-<project-number>.<region>.run.app`).
- **Caveat:** Cloud Run exposes multiple HTTPS origins per service (both `-<project-number>.<region>.run.app` and `-<hash>-<region-code>.a.run.app`, plus revision tag URLs like `https://<tag>---...run.app`), while `VESSEL_ORIGIN` currently accepts only a single origin.

### 3. Structured Cloud Logging works out of the box
Setting `VESSEL_ACCESS_LOG=json` writes one JSON record per request to stdout (`{"event":"vessel.request",...}`), which Cloud Logging parses automatically into `jsonPayload`:

```sh
gcloud logging read \
  'resource.type="cloud_run_revision" AND resource.labels.service_name="vessel-cloud-run" AND jsonPayload.event="vessel.request"' \
  --limit=10
```

### 4. Known Cloud Run incompatibility: GFE trace headers bypass `cache` and `prerender`
Tracked upstream in [handotdev/vessel#30](https://github.com/handotdev/vessel/issues/30).

Google Frontend (GFE) unconditionally injects `traceparent` and `x-cloud-trace-context` on every Cloud Run request. Because Vessel's public-read allowlist (`packages/blessjs/src/cache.mjs` and `native/src/prerender.blood`) only permits browser headers plus six `Forwarded`/`X-Forwarded-*`/`X-Real-IP` headers, any request through Cloud Run is treated as having `"custom request headers"`:
- Routes with `export const cache = { seconds: 30 }` return `X-Bless-Cache: bypass` on every request.
- Routes with `export const prerender = true` fall through to live SSR (`X-Bless-Cache: none`) instead of serving the prerendered HTML archive.

---

## Diagnostic Routes Included

| Route | Purpose |
| --- | --- |
| `/` | Interactive Vessel starter + live Cloud Run metadata (`K_SERVICE`, `K_REVISION`, instance ID, uptime, observed origin, `VESSEL_ORIGIN`). |
| `/cached` | `export const cache = { seconds: 30 }` probe to inspect `X-Bless-Cache` hits vs bypasses behind Cloud Run's GFE. |
| `/static-page` | `export const prerender = true` zero-JS page (`0 B` browser JS verified via `vessel explain`) to test `X-Bless-Cache: prerender`. |
| `/notes` | Same-page `load()` + `action()` form verifying `VESSEL_ORIGIN` same-origin POST validation and `Secure` `HttpOnly` cookies. |
| `/api/probe` | JSON dump of `request.url`, `origin`, all headers visible to Vessel after stripping, `requestId`, and Cloud Run env metadata. |
| `/healthz` | Lightweight JSON health check for Cloud Run startup/liveness probes. |

---

## Local Development & Verification

Requires Node.js 22.18+ (22.24+ recommended) and npm 10+.

```sh
npm ci
npm run dev -- --no-open
```

Verify types, production build, bundle output, and standalone compatibility:

```sh
npm run check
npm run build
npm run explain -- /
npm run explain -- /static-page
npm run build -- --standalone --target linux-x64
```

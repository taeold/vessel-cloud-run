# vessel-cloud-run

Deploy [Vessel](https://vesseljs.com/) (`vessel-react` `0.2.0-alpha.19`) on **Google Cloud Run** in ~14 seconds with no Dockerfile, no local Docker, and no Cloud Build.

Live demo: [vessel-cloud-run-1031356865188.us-central1.run.app](https://vessel-cloud-run-1031356865188.us-central1.run.app)

<img width="720" alt="Circulation — Vessel on Cloud Run" src="./docs/circulation.png" />

--------------------------------------------------------------------------------

## Deploy on Google Cloud Run

Requires Node.js 22.18+ locally (to build) and the `gcloud` CLI with `beta` components (`gcloud components install beta`).

### Step 1: Install & Cross-Compile Locally (~0.5 s)

```bash
npm ci
npm run build -- --standalone --target linux-x64
```

This compiles Blood, embedded V8, your React routes, CSS, and `public/` assets into a single 53 MB Linux x64 executable at `dist/vessel-cloud-run` (works from macOS Apple Silicon or Linux).

### Step 2: Deploy to Cloud Run

#### Option A: `--no-build` on `osonly24` (Recommended)

Uploads `dist/` directly onto Google's managed Ubuntu 24 OS-only runtime in ~13.6 seconds — zero Dockerfile, zero Docker daemon, zero Cloud Build.

```bash
export PROJECT_ID=$(gcloud config get-value project)
export PROJECT_NUM=$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')
export SERVICE="vessel-cloud-run"
export REGION="us-central1"

gcloud beta run deploy "${SERVICE}" \
  --source dist \
  --no-build \
  --base-image=osonly24 \
  --command=./vessel-cloud-run \
  --args="--host,0.0.0.0" \
  --region="${REGION}" \
  --cpu=1 --memory=512Mi \
  --min-instances=0 \
  --allow-unauthenticated \
  --set-env-vars="VESSEL_ORIGIN=https://${SERVICE}-${PROJECT_NUM}.${REGION}.run.app"

# Flags explained:
# --source dist --no-build: skips Cloud Build and overlays dist/ directly onto the base image (~13.6s total deploy)
# --base-image=osonly24: Google-managed Ubuntu 24 OS-only runtime with automatic OS security updates
# --command=./vessel-cloud-run --args="--host,0.0.0.0": listens on all interfaces using Cloud Run's injected $PORT (8080)
# VESSEL_ORIGIN=https://...: required behind Cloud Run's TLS terminator so same-origin POST actions don't 403
# --min-instances=0: scales to zero when idle (~399 ms cold start on wake)
```

Or run `./deploy.sh` to execute Step 1 + Option A in one shot.

#### Option B: Full Vessel Container (`Dockerfile`)

Use the included [`Dockerfile`](./Dockerfile) only if your app needs features Vessel's standalone binary rejects today: streaming pages, catch-all routes (`[...slug]`), `vessel.config.json` redirects/trailingSlash rules, custom `404.tsx`/`error.tsx`, multipart uploads, `onShutdown()` hooks, structured JSON access logs, or native Node addons.

```bash
gcloud run deploy "${SERVICE}" \
  --source . \
  --region="${REGION}" \
  --execution-environment=gen2 \
  --cpu=1 --memory=512Mi \
  --min-instances=0 \
  --allow-unauthenticated \
  --set-env-vars="VESSEL_ACCESS_LOG=json,VESSEL_ORIGIN=https://${SERVICE}-${PROJECT_NUM}.${REGION}.run.app"

# Flags & Dockerfile details explained:
# --execution-environment=gen2: avoids Gen1 gVisor's 2.33x Unix-socket IPC penalty between Blood and the Node renderer under concurrency
# VESSEL_ACCESS_LOG=json: writes one JSON record per request to stdout, parsed automatically by Cloud Logging into jsonPayload
# mkdir .vessel && chown 65532:65532 .vessel (in Dockerfile): required because Blood pins the build and opens a Unix socket inside .vessel/ at startup
# Optional: add --args="--engine,node" if you need >1 MiB upload bodies (up to 64 MiB) or >9 s request/stream timeouts (up to 60 min)
```

Or run `./deploy.sh container`.

### Step 3: Verify the Deployment

```bash
export URL="https://${SERVICE}-${PROJECT_NUM}.${REGION}.run.app"

# 1. Check live SSR + Server-Timing
curl -sI "${URL}/" | grep -iE '^(HTTP/|x-bless-engine:|server-timing:)'
```

```text
HTTP/2 200
x-bless-engine: standalone
server-timing: modules;dur=0.009, load;dur=0.095, render;dur=0.193, handler;dur=0.395
```

```bash
# 2. Verify same-origin POST action + Secure HttpOnly cookie (proves VESSEL_ORIGIN is wired)
curl -sI -X POST \
  -H "Origin: ${URL}" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data "note=hello-cloud-run" \
  "${URL}/notes" | grep -iE '^(HTTP/|location:|set-cookie:)'
```

```text
HTTP/2 303
location: /notes
set-cookie: vessel_note=hello-cloud-run; HttpOnly; Path=/; SameSite=Lax; Secure
```

```bash
# 3. Inspect runtime & proxy headers
curl -s "${URL}/api/probe"
```

```json
{
  "ok": true,
  "origin": "https://vessel-cloud-run-1031356865188.us-central1.run.app",
  "protocol": "https:",
  "runtime": {
    "service": "vessel-cloud-run",
    "port": "8080",
    "uptimeMs": 42
  }
}
```

--------------------------------------------------------------------------------

## Performance

Measured on Cloud Run (`us-central1`, 1 vCPU, 512 MiB, `vessel-react@0.2.0-alpha.19`):

- Local cross-compile (`--standalone --target linux-x64`): **0.53 s** (53 MB binary)
- End-to-end deploy (`--no-build --base-image=osonly24`): **13.6 s**
- Cold start from zero instances: **~399 ms** (Standalone) vs **~811 ms** (Full container)
- Zero-JS prerendered route (`/static-page`): **0 B** browser JavaScript (`760 B` HTML)

| Configuration | Exec Env | Seq SSR p50 (`handler`) | 16-way Burst `handler` p50 (p95) | Blood IPC p50 (16-way burst) |
| --- | --- | --- | --- | --- |
| **Standalone (Blood + V8)** | **Gen1** | **0.48 ms** | **0.28 ms** (0.42 ms) | 0 ms (in-process) |
| Standalone (Blood + V8) | Gen2 | 0.73 ms | 0.52 ms (1.72 ms) | 0 ms (in-process) |
| Full container (Blood + Node) | **Gen2** | 1.15 ms | 0.61 ms (1.03 ms) | **1.92 ms** (12.67 ms p95) |
| Full container (Blood + Node) | Gen1 | 0.82 ms | 0.70 ms (1.67 ms) | 4.46 ms (15.97 ms p95) |

--------------------------------------------------------------------------------

## Cloud Run Gotchas

1. **Always set `VESSEL_ORIGIN`:** Vessel strips `X-Forwarded-Proto` by design. Without `VESSEL_ORIGIN`, `request.url` resolves to `http://...`, causing HTTPS `<form method="post">` actions to fail with `403`. Note that `VESSEL_ORIGIN` accepts a single origin, so pick one canonical URL (custom domain or deterministic `-<project-number>.<region>.run.app`).
2. **Blood + Node needs Gen2; Standalone shines on Gen1:** In the full container, Blood talks to Node over a local Unix socket in `.vessel/`. Gen1's gVisor intercepts socket syscalls, making IPC **2.33× slower** under concurrency (`4.46 ms` vs `1.92 ms`). Standalone runs Blood + V8 in-process with zero IPC, so Gen1 is fastest (`0.28 ms` burst SSR).
3. **GFE trace headers currently bypass `X-Bless-Cache`:** Cloud Run's Google Frontend injects `traceparent` and `x-cloud-trace-context` on every request, which Vessel currently treats as custom headers — forcing `export const cache` and `export const prerender = true` onto the live render path. Tracked upstream in [handotdev/vessel#30](https://github.com/handotdev/vessel/issues/30).
4. **Blood's fixed limits:** Blood hardcodes `BODY_LIMIT = 1 MiB`, `DEADLINE = 10 s`, and `CLIENT_LIMIT = 256` concurrent connections. For larger uploads or long-lived streams on Cloud Run, use Option B with `--args="--engine,node"` (raises limits up to 64 MiB / 60 min).

--------------------------------------------------------------------------------

## Pricing

At `1 vCPU` and `512 MiB` RAM with `--min-instances=0`, Cloud Run scales to **$0 when idle** and includes a generous monthly free tier (2 million requests, 180,000 vCPU-seconds, 360,000 GiB-seconds). Beyond the free tier, request-billed usage is roughly **$0.000024/vCPU-sec** + **$0.40 per million requests** — with sub-millisecond Blood SSR, light-to-medium apps typically cost pennies per month.

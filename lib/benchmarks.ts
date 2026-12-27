export type PerfBar = {
  id: string
  label: string
  tag: string
  value: number
  unit: string
  detail: string
  highlight?: boolean
}

export type PerfTab = {
  id: "ssr" | "cold" | "deploy" | "zerojs"
  label: string
  headlineStat: string
  headlineCopy: string
  subnote: string
  bars: PerfBar[]
}

export const CLOUD_RUN_METRICS: PerfTab[] = [
  {
    id: "ssr",
    label: "Cloud Run SSR",
    headlineStat: "0.28 ms",
    headlineCopy: "median React SSR handler across 16 concurrent clients on Cloud Run.",
    subnote: "Measured on Cloud Run (us-central1, 1 vCPU, 512 MiB, Vessel 0.2.0-alpha.19). Cross-framework Linux benchmarks at vesseljs.com/benchmarks.",
    bars: [
      { id: "api", label: "JSON API (/api/probe)", tag: "p50", value: 0.25, unit: "ms", detail: "server handler · Blood standalone", highlight: true },
      { id: "burst", label: "React SSR · 16-way burst", tag: "p50", value: 0.28, unit: "ms", detail: "p95 0.42 ms · 32 concurrent requests", highlight: true },
      { id: "seq", label: "React SSR · single client", tag: "p50", value: 0.48, unit: "ms", detail: "render 0.28 ms · load 0.10 ms" },
    ],
  },
  {
    id: "cold",
    label: "Cold Start & Footprint",
    headlineStat: "399 ms",
    headlineCopy: "scale-from-zero cold start on Cloud Run from a single 53 MB executable.",
    subnote: "Blood packages routes, assets, and runtime into one Linux x64 binary running on debian:bookworm-slim.",
    bars: [
      { id: "push", label: "Compressed layer pushed", tag: "registry", value: 20.6, unit: "MB", detail: "delta pushed to Artifact Registry", highlight: true },
      { id: "bin", label: "Standalone ELF binary", tag: "linux-x64", value: 53, unit: "MB", detail: "single executable · all routes + assets", highlight: true },
      { id: "img", label: "Total container image", tag: "os-only", value: 189, unit: "MB", detail: "debian:bookworm-slim + binary" },
    ],
  },
  {
    id: "deploy",
    label: "Build & Deploy",
    headlineStat: "14.1 s",
    headlineCopy: "from local TypeScript source to live HTTPS on Cloud Run. No Dockerfile, no Docker, no Cloud Build.",
    subnote: "Cross-compile to linux-x64 in 0.53 s, then upload dist/ directly onto Cloud Run's managed osonly24 runtime with --no-build.",
    bars: [
      { id: "b-sa", label: "vessel build --standalone (linux-x64)", tag: "local", value: 0.53, unit: "s", detail: "single 53 MB Linux ELF binary", highlight: true },
      { id: "b-deploy", label: "gcloud beta run deploy --no-build", tag: "osonly24", value: 13.6, unit: "s", detail: "upload + revision + traffic routing (no container build)", highlight: true },
    ],
  },
  {
    id: "zerojs",
    label: "Zero-JS Output",
    headlineStat: "0 B",
    headlineCopy: "browser JavaScript on prerendered pages, verified at build time with vessel explain.",
    subnote: "Static routes ship plain HTML with zero hydration cost; interactive routes load React only where needed.",
    bars: [
      { id: "js-static", label: "/static-page (prerender = true)", tag: "mode: html", value: 0, unit: "KB", detail: "760 B HTML · 0 B client JS", highlight: true },
      { id: "js-home", label: "/ (interactive canvas + hooks)", tag: "mode: full", value: 77.3, unit: "KB", detail: "React 19 + Vessel client runtime (gzipped)" },
    ],
  },
]

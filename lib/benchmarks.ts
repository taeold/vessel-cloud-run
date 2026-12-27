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
    headlineCopy: "median React SSR handler under 16 concurrent clients on Cloud Run — powered by Blood + embedded V8 in a single binary.",
    subnote: "Measured live on Cloud Run (us-central1 · 1 vCPU · 512 MiB · Vessel 0.2.0-alpha.19). See vesseljs.com/benchmarks for cross-framework Linux comparisons (1.08 ms vs 19.02 ms Next.js).",
    bars: [
      { id: "api", label: "JSON API (/api/probe)", tag: "standalone", value: 0.25, unit: "ms", detail: "p50 server handler · Blood + V8 in-process", highlight: true },
      { id: "burst", label: "React SSR · 16-way burst", tag: "standalone", value: 0.28, unit: "ms", detail: "p95 0.42 ms · 32 concurrent requests", highlight: true },
      { id: "seq", label: "React SSR · single client", tag: "standalone", value: 0.48, unit: "ms", detail: "render 0.28 ms · load 0.10 ms" },
      { id: "blood-node", label: "React SSR · Blood + Node 22", tag: "full node", value: 0.82, unit: "ms", detail: "full Node.js APIs + JSON Cloud Logging" },
    ],
  },
  {
    id: "cold",
    label: "Cold Start & Image",
    headlineStat: "399 ms",
    headlineCopy: "scale-from-zero cold start on Cloud Run — half the time and less than half the image size of a Node.js container.",
    subnote: "Standalone packs Blood, V8, React routes, CSS, and public assets into one 53 MB Linux executable running on debian:bookworm-slim with no Node.js installed.",
    bars: [
      { id: "cold-sa", label: "Cold start · Standalone (Blood + V8)", tag: "189 MB image", value: 399, unit: "ms", detail: "53 MB binary on OS-only debian:bookworm-slim", highlight: true },
      { id: "cold-bn", label: "Cold start · Blood + Node 22", tag: "404 MB image", value: 811, unit: "ms", detail: "node:22.24-bookworm-slim + node_modules" },
    ],
  },
  {
    id: "deploy",
    label: "Build & Deploy",
    headlineStat: "0.65 s",
    headlineCopy: "to cross-compile the entire Linux x64 Blood + V8 binary locally — ship an OS-only container with no remote build step.",
    subnote: "vessel build --standalone --target linux-x64 compiles from macOS or Linux in under a second. Your Cloud Run image needs no npm ci, no TypeScript, and no Node.js layer.",
    bars: [
      { id: "b-reg", label: "vessel build (bundle + tsc parallel)", tag: "local", value: 0.43, unit: "s", detail: "6 routes · esbuild + tsgo + prerender", highlight: true },
      { id: "b-sa", label: "vessel build --standalone (linux-x64)", tag: "local", value: 0.65, unit: "s", detail: "outputs single 53 MB Linux ELF binary", highlight: true },
      { id: "b-img", label: "OS-only Docker package (no build stage)", tag: "COPY only", value: 1.9, unit: "s", detail: "FROM debian:bookworm-slim + COPY binary" },
    ],
  },
  {
    id: "zerojs",
    label: "Zero-JS Output",
    headlineStat: "0 B",
    headlineCopy: "browser JavaScript shipped on static/prerendered pages — verified automatically at build time with vessel explain.",
    subnote: "Vessel strips client hydration completely when a page needs no hooks, while keeping full React interactivity on dynamic routes like this one.",
    bars: [
      { id: "js-static", label: "/static-page (prerender = true)", tag: "mode: html", value: 0, unit: "KB", detail: "760 B HTML · 0 B client JS", highlight: true },
      { id: "js-home", label: "/ (interactive canvas + hooks)", tag: "mode: full", value: 77.3, unit: "KB", detail: "React 19 + Vessel client runtime (gzipped)" },
    ],
  },
]

export const LIVE_SHOWCASE_MODES = [
  {
    label: "Standalone · Blood + V8",
    mode: "standalone-gen1",
    url: "https://vessel-cloud-run-standalone-1031356865188.us-central1.run.app",
  },
  {
    label: "Regular · Blood + Node 22",
    mode: "blood-gen2",
    url: "https://vessel-cloud-run-1031356865188.us-central1.run.app",
  },
] as const

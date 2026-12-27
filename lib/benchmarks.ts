export type BenchmarkBar = {
  id: string
  label: string
  gen: "gen1" | "gen2"
  engine: "standalone" | "node" | "blood"
  value: number
  unit: string
  detail: string
  highlight?: boolean
}

export type BenchmarkTab = {
  id: "burst" | "ssr" | "ipc" | "cold"
  label: string
  headlineStat: string
  headlineCopy: string
  subnote: string
  bars: BenchmarkBar[]
}

export const CLOUD_RUN_BENCHMARKS: BenchmarkTab[] = [
  {
    id: "burst",
    label: "16-way Burst SSR",
    headlineStat: "0.28 ms",
    headlineCopy: "median server handler on Standalone (Gen1) under 16 concurrent clients — 18× less total server time than Blood + Node on Gen1.",
    subnote: "32 concurrent requests (16 workers) to / · Cloud Run us-central1 · 1 vCPU · 512 MiB · Vessel 0.2.0-alpha.19. Lower is better.",
    bars: [
      { id: "s1", label: "Standalone · Gen1", gen: "gen1", engine: "standalone", value: 0.28, unit: "ms", detail: "p95 0.42 ms · in-process V8", highlight: true },
      { id: "n1", label: "Node Engine · Gen1", gen: "gen1", engine: "node", value: 0.48, unit: "ms", detail: "p95 0.74 ms · single process" },
      { id: "s2", label: "Standalone · Gen2", gen: "gen2", engine: "standalone", value: 0.52, unit: "ms", detail: "p95 1.72 ms · in-process V8" },
      { id: "n2", label: "Node Engine · Gen2", gen: "gen2", engine: "node", value: 0.58, unit: "ms", detail: "p95 0.79 ms · single process" },
      { id: "b2", label: "Blood + Node · Gen2", gen: "gen2", engine: "blood", value: 2.52, unit: "ms", detail: "1.92 ms IPC + 0.61 ms handler" },
      { id: "b1", label: "Blood + Node · Gen1", gen: "gen1", engine: "blood", value: 5.16, unit: "ms", detail: "4.46 ms gVisor IPC + 0.70 ms handler" },
    ],
  },
  {
    id: "ipc",
    label: "Blood IPC (Gen1 vs Gen2)",
    headlineStat: "2.33×",
    headlineCopy: "faster Blood → Node Unix-socket IPC on Gen2 under 16-way burst (1.92 ms vs 4.46 ms on Gen1 gVisor).",
    subnote: "Blood proxies live routes to Node over a local Unix socket in .vessel/. Gen1 intercepts every socket syscall in gVisor; Gen2 runs a full Linux kernel.",
    bars: [
      { id: "s-ipc", label: "Standalone · In-Process", gen: "gen1", engine: "standalone", value: 0.0, unit: "ms", detail: "0 ms IPC · Blood + V8 share one binary", highlight: true },
      { id: "n-ipc", label: "Node Engine · Direct", gen: "gen1", engine: "node", value: 0.0, unit: "ms", detail: "0 ms IPC · Node listens on PORT directly" },
      { id: "b1-seq", label: "Blood + Node · Gen1 (1 client)", gen: "gen1", engine: "blood", value: 0.67, unit: "ms", detail: "p95 1.28 ms sequential" },
      { id: "b2-seq", label: "Blood + Node · Gen2 (1 client)", gen: "gen2", engine: "blood", value: 0.81, unit: "ms", detail: "p95 1.32 ms sequential" },
      { id: "b2-b", label: "Blood + Node · Gen2 (16 burst)", gen: "gen2", engine: "blood", value: 1.92, unit: "ms", detail: "p95 12.67 ms · native Linux sockets", highlight: true },
      { id: "b1-b", label: "Blood + Node · Gen1 (16 burst)", gen: "gen1", engine: "blood", value: 4.46, unit: "ms", detail: "p95 15.97 ms · gVisor syscall tax" },
    ],
  },
  {
    id: "ssr",
    label: "Sequential SSR (p50)",
    headlineStat: "0.48 ms",
    headlineCopy: "median single-client React SSR on Standalone (Gen1) — 2.4× faster than Blood + Node on Gen2.",
    subnote: "25 sequential warm requests to / after 5 warmup hits · Server-Timing handler duration (ms). Lower is better.",
    bars: [
      { id: "ssr-s1", label: "Standalone · Gen1", gen: "gen1", engine: "standalone", value: 0.48, unit: "ms", detail: "render 0.28 ms · API 0.25 ms", highlight: true },
      { id: "ssr-s2", label: "Standalone · Gen2", gen: "gen2", engine: "standalone", value: 0.73, unit: "ms", detail: "render 0.33 ms · API 0.30 ms" },
      { id: "ssr-b1", label: "Blood + Node · Gen1", gen: "gen1", engine: "blood", value: 0.82, unit: "ms", detail: "render 0.42 ms (+0.67 ms IPC)" },
      { id: "ssr-n1", label: "Node Engine · Gen1", gen: "gen1", engine: "node", value: 0.83, unit: "ms", detail: "render 0.40 ms · API 0.59 ms" },
      { id: "ssr-n2", label: "Node Engine · Gen2", gen: "gen2", engine: "node", value: 1.09, unit: "ms", detail: "render 0.54 ms · API 0.67 ms" },
      { id: "ssr-b2", label: "Blood + Node · Gen2", gen: "gen2", engine: "blood", value: 1.15, unit: "ms", detail: "render 0.63 ms (+0.81 ms IPC)" },
    ],
  },
  {
    id: "cold",
    label: "Cold Start & Image",
    headlineStat: "2.03×",
    headlineCopy: "faster scale-from-zero on Standalone (399 ms vs 811 ms) with less than half the container image size (189 MB vs 404 MB).",
    subnote: "Measured on fresh scale-from-zero Cloud Run revisions (1 vCPU, 512 MiB, startup CPU boost enabled). Lower is better.",
    bars: [
      { id: "c-s", label: "Standalone · Cold TTFB", gen: "gen1", engine: "standalone", value: 399, unit: "ms", detail: "189 MB image (53 MB ELF binary on bookworm-slim)", highlight: true },
      { id: "c-b", label: "Blood + Node · Cold TTFB", gen: "gen1", engine: "blood", value: 811, unit: "ms", detail: "404 MB image (node:22.24-bookworm-slim)" },
    ],
  },
]

export const LIVE_ENDPOINTS = [
  { label: "Blood · Gen2", mode: "blood-gen2", url: "https://blood-gen2---vessel-cloud-run-m3or2v2pna-uc.a.run.app" },
  { label: "Blood · Gen1", mode: "blood-gen1", url: "https://blood-gen1---vessel-cloud-run-m3or2v2pna-uc.a.run.app" },
  { label: "Node · Gen2", mode: "node-gen2", url: "https://node-gen2---vessel-cloud-run-m3or2v2pna-uc.a.run.app" },
  { label: "Node · Gen1", mode: "node-gen1", url: "https://node-gen1---vessel-cloud-run-m3or2v2pna-uc.a.run.app" },
  { label: "Standalone · Gen2", mode: "standalone-gen2", url: "https://standalone-gen2---vessel-cloud-run-standalone-m3or2v2pna-uc.a.run.app" },
  { label: "Standalone · Gen1", mode: "standalone-gen1", url: "https://standalone-gen1---vessel-cloud-run-standalone-m3or2v2pna-uc.a.run.app" },
] as const

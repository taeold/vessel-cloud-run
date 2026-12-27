import { useEffect, useState } from "react"
import { type LoadContext, type PageProps } from "vessel-react"
import { CLOUD_RUN_METRICS, LIVE_SHOWCASE_MODES, type PerfTab } from "../lib/benchmarks"
import { CirculationCanvas } from "../lib/circulation"
import { getRuntimeSnapshot, recordPulse } from "../lib/runtime.server"
import "../lib/fonts.css"
import "./style.css"

export function load(_ctx: LoadContext) {
  return { runtime: getRuntimeSnapshot() }
}

// No response headers -> Vessel refreshes hydrated data in place with zero layout shift.
export function action() {
  recordPulse()
}

type LiveSample = {
  n: number
  rttMs: number
  engine: string
  handlerMs: number | null
  instanceId: string
}

function parseTimingNum(header: string | null, key: string): number | null {
  if (!header) return null
  for (const part of header.split(",")) {
    const m = part.trim().match(/^([a-zA-Z0-9_-]+);dur=([0-9.]+)/)
    if (m && m[1] === key) return Number(m[2])
  }
  return null
}

function percentile(values: number[], p: number): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((p / 100) * (sorted.length - 1))))
  return sorted[idx]
}

const DEPLOY_TABS = {
  prebuilt: {
    label: "OS-only · no remote build",
    cmd: "npm run build -- --standalone --target linux-x64 && docker build -f Dockerfile.prebuilt -t $IMG . && gcloud run deploy vessel-cloud-run --image $IMG",
    note: "0.5 s local cross-compile → 6-line debian:bookworm-slim image (no npm ci, no Node.js, ~20 MB pushed).",
  },
  source: {
    label: "1-command script",
    cmd: "./deploy.sh standalone",
    note: "Builds and deploys the single Blood + V8 binary to Cloud Run and sets VESSEL_ORIGIN automatically.",
  },
  regular: {
    label: "Blood + Node 22",
    cmd: "./deploy.sh blood",
    note: "Full Node.js 22 runtime + native Blood HTTP listener + structured JSON Cloud Logging.",
  },
} as const

export default function Page({ data, pending }: PageProps<typeof load, typeof action>) {
  const { runtime } = data
  const isStandalone = runtime.deployMode.includes("standalone")
  const activeModeKey = isStandalone ? "standalone" : "blood"
  const runtimeDisplay = isStandalone ? "Blood + V8" : "Blood + Node 22"

  const [activeTabId, setActiveTabId] = useState<PerfTab["id"]>("ssr")
  const [deployTab, setDeployTab] = useState<keyof typeof DEPLOY_TABS>("prebuilt")
  const [copied, setCopied] = useState(false)
  const [surge, setSurge] = useState(0)
  const [samples, setSamples] = useState<LiveSample[]>([])
  const [runningBurst, setRunningBurst] = useState(false)
  const [burstError, setBurstError] = useState<string | null>(null)

  useEffect(() => {
    if (runtime.pulseCount > 0) setSurge(s => s + 1)
  }, [runtime.pulseCount])

  const activeTab = CLOUD_RUN_METRICS.find(t => t.id === activeTabId) ?? CLOUD_RUN_METRICS[0]
  const maxBar = Math.max(...activeTab.bars.map(b => b.value), 0.01)

  const handlerNums = samples.map(s => s.handlerMs).filter((v): v is number => v !== null)
  const liveP50 = percentile(handlerNums, 50)
  const liveP95 = percentile(handlerNums, 95)
  const liveMin = handlerNums.length ? Math.min(...handlerNums) : null

  async function runLiveSprint() {
    setRunningBurst(true)
    setBurstError(null)
    setSurge(s => s + 1)
    try {
      const jobs = Array.from({ length: 10 }, async (_, idx) => {
        const t0 = performance.now()
        const res = await fetch(`/api/probe?run=${Date.now()}-${idx}`, { cache: "no-store" })
        const rttMs = Math.round(performance.now() - t0)
        const st = res.headers.get("server-timing")
        const engine = res.headers.get("x-bless-engine") ?? "blood"
        const json = await res.json() as { runtime?: { instanceId?: string } }
        return {
          n: idx + 1,
          rttMs,
          engine,
          handlerMs: parseTimingNum(st, "handler"),
          instanceId: json.runtime?.instanceId ?? "—",
        } satisfies LiveSample
      })
      const results = await Promise.all(jobs)
      setSamples(results)
      setSurge(s => s + 1)
    } catch {
      setBurstError("Could not reach /api/probe. Try again in a moment.")
    } finally {
      setRunningBurst(false)
    }
  }

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(DEPLOY_TABS[deployTab].cmd)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="circ-root">
      <link rel="icon" href="/star.svg" />
      <title>Circulation · Vessel on Cloud Run</title>

      <header className="circ-topbar">
        <a className="circ-brand" href="/">
          <svg aria-hidden="true" viewBox="0 0 24 32" width="15" height="20" fill="currentColor">
            <path d="M12 1C12 1 2 13.4 2 20.5C2 26.3 6.5 31 12 31C17.5 31 22 26.3 22 20.5C22 13.4 12 1 12 1Z" />
          </svg>
          <span>Circulation</span>
        </a>
        <nav className="circ-nav" aria-label="Links">
          <a href="https://vesseljs.com" target="_blank" rel="noreferrer">Vessel</a>
          <a href="https://github.com/taeold/vessel-cloud-run" target="_blank" rel="noreferrer">GitHub</a>
        </nav>
      </header>

      <main className="circ-main">
        <section className="circ-hero">
          <CirculationCanvas surgeTrigger={surge} />
          <div className="circ-hero-copy">
            <h1>
              Blood <em>runs</em> through Vessels.
            </h1>
            <p className="circ-lead">
              Your Vessel app is alive on Google Cloud Run — sub-millisecond React SSR powered by
              Blood.
            </p>

            <div className="circ-actions">
              <form method="post" className="circ-pulse-form" onSubmit={() => setSurge(s => s + 1)}>
                <button type="submit" className="btn-primary" disabled={pending}>
                  <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 10h3.5l2-5.5 3.5 11 2.2-5.5H18" />
                  </svg>
                  <span className="btn-label-stack">
                    <span className={pending ? "is-hidden" : ""}>Pump a pulse</span>
                    <span className={pending ? "" : "is-hidden"} aria-hidden={!pending}>Pumping…</span>
                  </span>
                  <span className="btn-count" aria-live="polite">{runtime.pulseCount}</span>
                </button>
              </form>
              <button
                type="button"
                className="btn-ghost"
                onClick={runLiveSprint}
                disabled={runningBurst}
              >
                <span className="btn-label-stack">
                  <span className={runningBurst ? "is-hidden" : ""}>Run 10 live requests</span>
                  <span className={runningBurst ? "" : "is-hidden"} aria-hidden={!runningBurst}>Running 10…</span>
                </span>
              </button>
            </div>

            <dl className="vitals-strip" aria-label="Live container telemetry">
              <div>
                <dt>Engine</dt>
                <dd>{runtimeDisplay}</dd>
              </div>
              <div>
                <dt>Instance</dt>
                <dd>{runtime.instanceId}</dd>
              </div>
              <div>
                <dt>Requests</dt>
                <dd>#{runtime.requestsServed}</dd>
              </div>
              <div>
                <dt>Uptime</dt>
                <dd>{(runtime.uptimeMs / 1000).toFixed(1)}s</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="circ-band" aria-labelledby="bench-heading">
          <div className="circ-rail">
            <h2 id="bench-heading">really fast</h2>
            <p>
              Measured on Cloud Run (<code>us-central1</code> · 1 vCPU · 512 MiB) running Vessel{" "}
              <code>0.2.0-alpha.19</code>.
            </p>
            <p className="rail-note">
              Blood compiles your app and V8 into one 53 MB binary in 0.5 s — no Node.js runtime
              required in production.
            </p>
          </div>

          <div className="circ-body">
            <div className="tab-row" role="tablist" aria-label="Performance view">
              {CLOUD_RUN_METRICS.map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={tab.id === activeTab.id}
                  className={tab.id === activeTab.id ? "tab-btn active" : "tab-btn"}
                  onClick={() => setActiveTabId(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="headline-stat">
              <strong className="stat-figure">{activeTab.headlineStat}</strong>
              <p className="stat-copy">{activeTab.headlineCopy}</p>
            </div>

            <div className="bar-chart" role="list">
              {activeTab.bars.map(bar => {
                const pct = bar.value === 0 ? 1.5 : Math.max(4, (bar.value / maxBar) * 100)
                const formatted =
                  bar.value === 0
                    ? "0"
                    : bar.value < 10
                      ? bar.value.toFixed(2)
                      : bar.value < 100 && !Number.isInteger(bar.value)
                        ? bar.value.toFixed(1)
                        : String(Math.round(bar.value))
                return (
                  <div className="bar-row" key={bar.id} role="listitem">
                    <div className="bar-meta">
                      <span className="bar-label">
                        {bar.label}
                        <span className="gen-tag">{bar.tag}</span>
                      </span>
                      <span className="bar-detail">{bar.detail}</span>
                    </div>
                    <div className="bar-track-wrap">
                      <div className="bar-track">
                        <div
                          className={bar.highlight ? "bar-fill bar-fill-hot" : "bar-fill"}
                          style={{ width: `${pct.toFixed(1)}%` }}
                        />
                      </div>
                      <span className={bar.highlight ? "bar-val hot" : "bar-val"}>
                        {formatted} {bar.unit}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>

            <p className="chart-footnote">{activeTab.subnote}</p>

            <div className="sprint-panel">
              <div className="sprint-head">
                <div className="sprint-summary">
                  <span>Live container benchmark</span>
                  {liveP50 !== null && (
                    <span className="sprint-pills">
                      <code>p50 {liveP50.toFixed(2)} ms</code>
                      <code>p95 {liveP95?.toFixed(2)} ms</code>
                      <code>min {liveMin?.toFixed(2)} ms</code>
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-inline"
                  onClick={runLiveSprint}
                  disabled={runningBurst}
                >
                  {runningBurst ? "Running…" : samples.length ? "Run 10 again" : "Run 10 requests"}
                </button>
              </div>
              {burstError && <p className="form-error" role="alert">{burstError}</p>}
              {samples.length > 0 ? (
                <table className="sprint-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Engine</th>
                      <th>Server handler</th>
                      <th>Client RTT</th>
                      <th>Instance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {samples.map(s => (
                      <tr key={s.n}>
                        <td>{s.n}</td>
                        <td>{s.engine}</td>
                        <td>{s.handlerMs !== null ? `${s.handlerMs.toFixed(2)} ms` : "—"}</td>
                        <td>{s.rttMs} ms</td>
                        <td>{s.instanceId}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="sprint-empty">
                  Fire 10 parallel requests against this container to inspect live{" "}
                  <code>Server-Timing</code> latency right in your browser.
                </p>
              )}
            </div>

            <div className="rev-switcher">
              <span className="rev-switcher-label">Live on Cloud Run</span>
              <div className="rev-links">
                {LIVE_SHOWCASE_MODES.map(ep => (
                  <a
                    key={ep.mode}
                    href={ep.url}
                    className={activeModeKey === ep.mode ? "rev-link current" : "rev-link"}
                  >
                    {ep.label}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="circ-band" aria-labelledby="deploy-heading">
          <div className="circ-rail">
            <h2 id="deploy-heading">deploy to cloud run</h2>
            <p>
              Cross-compile a standalone Linux binary in 0.5 s, drop it into an OS-only{" "}
              <code>debian:bookworm-slim</code> image, and deploy straight to Cloud Run.
            </p>
          </div>

          <div className="circ-body">
            <div className="tab-row" role="tablist" aria-label="Deploy mode">
              {(["prebuilt", "source", "regular"] as const).map(key => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={deployTab === key}
                  className={deployTab === key ? "tab-btn active" : "tab-btn"}
                  onClick={() => { setDeployTab(key); setCopied(false) }}
                >
                  {DEPLOY_TABS[key].label}
                </button>
              ))}
            </div>

            <div className="cmd-box">
              <code>{DEPLOY_TABS[deployTab].cmd}</code>
              <button type="button" className="btn-inline" onClick={copyCommand}>
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="chart-footnote">{DEPLOY_TABS[deployTab].note}</p>

            <pre className="dockerfile-preview"><code>{`FROM debian:bookworm-slim
WORKDIR /app
ENV PORT=8080
COPY --chown=65532:65532 dist/vessel-cloud-run ./vessel-cloud-run
USER 65532:65532
ENTRYPOINT ["/app/vessel-cloud-run", "--host", "0.0.0.0"]`}</code></pre>
          </div>
        </section>
      </main>
    </div>
  )
}

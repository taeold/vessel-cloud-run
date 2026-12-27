import { useEffect, useState } from "react"
import { Link, type LoadContext, type PageProps } from "vessel-react"
import { CLOUD_RUN_METRICS, LIVE_SHOWCASE_MODES, type PerfTab } from "../lib/benchmarks"
import { CirculationCanvas } from "../lib/circulation"
import { getRuntimeSnapshot, recordPulse } from "../lib/runtime.server"
import "../lib/fonts.css"
import "./style.css"

export function load({ request }: LoadContext) {
  const runtime = getRuntimeSnapshot()
  const url = new URL(request.url)
  const originMatches =
    !runtime.vesselOrigin || runtime.vesselOrigin.replace(/\/$/, "") === url.origin

  return {
    runtime,
    observedOrigin: url.origin,
    originMatches,
  }
}

// Return nothing and set no headers so Vessel refreshes hydrated data in place
// with zero 303 page reload and zero layout shift. (Cookie action tested on /notes.)
export function action() {
  recordPulse()
}

type LiveSample = {
  n: number
  rttMs: number
  engine: string
  handlerMs: number | null
  ingressMs: number | null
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
    note: "0.65 s local cross-compile → 4-line debian:bookworm-slim image (no npm ci, no Node.js, no remote build stage). 189 MB total.",
  },
  source: {
    label: "1-command script (Blood)",
    cmd: "./deploy.sh standalone",
    note: "Builds and deploys the single Blood + V8 binary to Cloud Run and pre-wires VESSEL_ORIGIN automatically on the first deploy.",
  },
  regular: {
    label: "Blood + Node 22 (full APIs)",
    cmd: "./deploy.sh blood",
    note: "Full Node.js 22 runtime + native Blood listener + VESSEL_ACCESS_LOG=json structured Cloud Logging.",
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
        const engine = res.headers.get("x-bless-engine") ?? "unknown"
        const json = await res.json() as { runtime?: { instanceId?: string } }
        return {
          n: idx + 1,
          rttMs,
          engine,
          handlerMs: parseTimingNum(st, "handler"),
          ingressMs: parseTimingNum(st, "ingress"),
          instanceId: json.runtime?.instanceId ?? "—",
        } satisfies LiveSample
      })
      const results = await Promise.all(jobs)
      setSamples(results)
      setSurge(s => s + 1)
    } catch {
      setBurstError("Could not reach /api/probe. Check your connection and try again.")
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
          <svg aria-hidden="true" viewBox="0 0 24 32" width="16" height="21" fill="currentColor">
            <path d="M12 1C12 1 2 13.4 2 20.5C2 26.3 6.5 31 12 31C17.5 31 22 26.3 22 20.5C22 13.4 12 1 12 1Z" />
          </svg>
          <span>Circulation</span>
          <span className="circ-sep" aria-hidden="true">/</span>
          <span className="circ-subbrand">Vessel × Cloud Run</span>
        </a>
        <nav className="circ-nav" aria-label="Diagnostic routes">
          <Link href="/static-page">Zero-JS</Link>
          <Link href="/notes">Action</Link>
          <Link href="/cached">Cache</Link>
          <a href="/api/probe">Probe JSON</a>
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
              Your Vessel app is alive on Google Cloud Run — powered by Blood with
              sub-millisecond React SSR and zero-JS static pages.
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
                  <span className={runningBurst ? "is-hidden" : ""}>Sprint 10 live requests</span>
                  <span className={runningBurst ? "" : "is-hidden"} aria-hidden={!runningBurst}>Sprinting 10…</span>
                </span>
              </button>
            </div>

            <dl className="vitals-strip" aria-label="Live container telemetry">
              <div>
                <dt>Engine</dt>
                <dd>{runtimeDisplay}</dd>
              </div>
              <div>
                <dt>Service</dt>
                <dd title={runtime.service}>{runtime.service}</dd>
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
              <div>
                <dt>Port</dt>
                <dd>{runtime.port}</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="circ-band" aria-labelledby="bench-heading">
          <div className="circ-rail">
            <h2 id="bench-heading">really fast</h2>
            <p>
              Real numbers measured on Cloud Run (<code>us-central1</code> · 1 vCPU · 512 MiB)
              running Vessel <code>0.2.0-alpha.19</code>.
            </p>
            <p className="rail-note">
              Blood compiles your app and V8 into one 53 MB binary in 0.65 s — no Node.js runtime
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

            <div className="rev-switcher">
              <span className="rev-switcher-label">Try live on Cloud Run</span>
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

        <section className="circ-band" aria-labelledby="live-heading">
          <div className="circ-rail">
            <h2 id="live-heading">live pulse</h2>
            <p>
              Don&apos;t take a static chart&apos;s word for it — fire 10 parallel requests at this
              container right now and inspect real <code>Server-Timing</code> headers.
            </p>
          </div>

          <div className="circ-body">
            <div className="sprint-panel">
              <div className="sprint-head">
                <div className="sprint-summary">
                  <span>Live <code>/api/probe</code> burst</span>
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
                      <th>Handler</th>
                      <th>IPC ingress</th>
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
                        <td>{s.ingressMs !== null ? `${s.ingressMs.toFixed(2)} ms` : "0.00 ms"}</td>
                        <td>{s.rttMs} ms</td>
                        <td>{s.instanceId}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="sprint-empty">
                  Hit &ldquo;Run 10 requests&rdquo; to measure live Blood handler latency, p50/p95,
                  and Cloud Run instance reuse on this exact container.
                </p>
              )}
            </div>

            <div className="check-list">
              <div className="check-item">
                <span className="check-dot ok" aria-hidden="true" />
                <div>
                  <strong>Port contract</strong>
                  <span>Bound to <code>PORT={runtime.port}</code> on <code>0.0.0.0</code> as non-root UID <code>65532</code>.</span>
                </div>
              </div>
              <div className="check-item">
                <span className={data.originMatches ? "check-dot ok" : "check-dot warn"} aria-hidden="true" />
                <div>
                  <strong>Same-origin HTTPS</strong>
                  <span>
                    Observed <code>{data.observedOrigin}</code> ·{" "}
                    <code>VESSEL_ORIGIN={runtime.vesselOrigin ?? "(unset)"}</code>
                  </span>
                </div>
              </div>
              <div className="check-item">
                <span className="check-dot warn" aria-hidden="true" />
                <div>
                  <strong>Cloud Run GFE trace headers</strong>
                  <span>
                    GFE injects <code>traceparent</code> + <code>x-cloud-trace-context</code>,
                    currently bypassing <code>X-Bless-Cache</code> (tracked in{" "}
                    <a href="https://github.com/handotdev/vessel/issues/30" target="_blank" rel="noreferrer">
                      handotdev/vessel#30
                    </a>
                    ).
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="circ-band" aria-labelledby="deploy-heading">
          <div className="circ-rail">
            <h2 id="deploy-heading">no remote build</h2>
            <p>
              Vessel cross-compiles a standalone Linux binary in under a second — drop it into an
              OS-only <code>debian:bookworm-slim</code> image and ship straight to Cloud Run.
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

            <div className="probe-links">
              <Link href="/static-page"><code>/static-page</code> · 0 B client JS prerendered HTML</Link>
              <Link href="/notes"><code>/notes</code> · Same-page POST action &amp; Secure cookie</Link>
              <Link href="/cached"><code>/cached</code> · 30s public loader cache probe</Link>
              <a href="/api/probe"><code>/api/probe</code> · Raw headers &amp; runtime JSON</a>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

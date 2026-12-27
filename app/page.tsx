import { useEffect, useState } from "react"
import { Link, type ActionContext, type LoadContext, type PageProps } from "vessel-react"
import { CLOUD_RUN_BENCHMARKS, LIVE_ENDPOINTS, type BenchmarkTab } from "../lib/benchmarks"
import { CirculationCanvas } from "../lib/circulation"
import { getRuntimeSnapshot, recordPulse } from "../lib/runtime.server"
import "../lib/fonts.css"
import "./style.css"

function parseBeatsCookie(cookieHeader: string): number {
  const m = cookieHeader.match(/(?:^|;\s*)vessel_beats=(\d+)/)
  return m ? Math.min(99999, Number(m[1]) || 0) : 0
}

export function load({ request }: LoadContext) {
  const runtime = getRuntimeSnapshot()
  const url = new URL(request.url)
  const myBeats = parseBeatsCookie(request.headers.get("cookie") ?? "")
  const originMatches =
    !runtime.vesselOrigin || runtime.vesselOrigin.replace(/\/$/, "") === url.origin

  return {
    runtime,
    myBeats,
    observedOrigin: url.origin,
    observedProtocol: url.protocol,
    originMatches,
  }
}

export function action({ request, headers }: ActionContext) {
  recordPulse()
  const current = parseBeatsCookie(request.headers.get("cookie") ?? "")
  const next = current + 1
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : ""
  headers.append(
    "Set-Cookie",
    `vessel_beats=${next}; HttpOnly; Path=/; SameSite=Lax${secure}`,
  )
}

type LiveSample = {
  n: number
  rttMs: number
  engine: string
  handlerMs: string
  ingressMs: string
  instanceId: string
  status: number
}

function parseTiming(header: string | null): Record<string, string> {
  const out: Record<string, string> = {}
  if (!header) return out
  for (const part of header.split(",")) {
    const m = part.trim().match(/^([a-zA-Z0-9_-]+);dur=([0-9.]+)/)
    if (m) out[m[1]] = Number(m[2]).toFixed(2)
  }
  return out
}

const DEPLOY_COMMANDS: Record<"blood" | "node" | "standalone", { label: string; cmd: string; note: string }> = {
  node: {
    label: "--engine node (recommended)",
    cmd: "./deploy.sh node",
    note: "Single Node.js 22 process. Zero Blood→Node IPC hop, 64 MiB upload ceiling, 60 min timeout.",
  },
  blood: {
    label: "Blood + Node (Gen2)",
    cmd: "EXEC_ENV=gen2 ./deploy.sh blood",
    note: "Native 551 KB Blood listener + Node renderer. Use Cloud Run Gen2 for 2.33× faster Unix-socket IPC under burst.",
  },
  standalone: {
    label: "Standalone (Blood + V8)",
    cmd: "./deploy.sh standalone",
    note: "Single 53 MB ELF binary on debian:bookworm-slim (189 MB total). ~399 ms cold start, 0.28 ms burst SSR.",
  },
}

export default function Page({ data, pending }: PageProps<typeof load, typeof action>) {
  const { runtime } = data
  const [activeTabId, setActiveTabId] = useState<BenchmarkTab["id"]>("burst")
  const [deployModeTab, setDeployModeTab] = useState<"node" | "blood" | "standalone">("node")
  const [copied, setCopied] = useState(false)
  const [surge, setSurge] = useState(0)
  const [samples, setSamples] = useState<LiveSample[]>([])
  const [runningBurst, setRunningBurst] = useState(false)
  const [burstError, setBurstError] = useState<string | null>(null)

  useEffect(() => {
    if (data.myBeats > 0 || runtime.pulseCount > 0) {
      setSurge(s => s + 1)
    }
  }, [data.myBeats, runtime.pulseCount])

  const activeTab = CLOUD_RUN_BENCHMARKS.find(t => t.id === activeTabId) ?? CLOUD_RUN_BENCHMARKS[0]
  const maxBar = Math.max(...activeTab.bars.map(b => b.value), 0.01)

  async function runLiveSprint() {
    setRunningBurst(true)
    setBurstError(null)
    setSurge(s => s + 1)
    try {
      const jobs = Array.from({ length: 6 }, async (_, idx) => {
        const t0 = performance.now()
        const res = await fetch(`/api/probe?run=${Date.now()}-${idx}`, { cache: "no-store" })
        const rttMs = Math.round(performance.now() - t0)
        const timing = parseTiming(res.headers.get("server-timing"))
        const engine = res.headers.get("x-bless-engine") ?? "unknown"
        const json = await res.json() as { runtime?: { instanceId?: string } }
        return {
          n: idx + 1,
          rttMs,
          engine,
          handlerMs: timing.handler ?? "—",
          ingressMs: timing.ingress ?? "0.00",
          instanceId: json.runtime?.instanceId ?? "—",
          status: res.status,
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
      await navigator.clipboard.writeText(DEPLOY_COMMANDS[deployModeTab].cmd)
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
          <Link href="/cached">Cache</Link>
          <Link href="/static-page">Zero-JS</Link>
          <Link href="/notes">Action</Link>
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
              Your Vessel container is alive on Google Cloud Run — serving{" "}
              <code>{runtime.revision}</code> ({runtime.execEnv} · {runtime.deployMode}) with
              sub-millisecond React SSR.
            </p>

            <div className="circ-actions">
              <form method="post" className="circ-pulse-form" onSubmit={() => setSurge(s => s + 1)}>
                <button type="submit" className="btn-primary" disabled={pending}>
                  <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 10h3.5l2-5.5 3.5 11 2.2-5.5H18" />
                  </svg>
                  {pending ? "Pumping…" : "Pump a pulse"}
                  <span className="btn-count" aria-live="polite">{runtime.pulseCount}</span>
                </button>
              </form>
              <button
                type="button"
                className="btn-ghost"
                onClick={runLiveSprint}
                disabled={runningBurst}
              >
                {runningBurst ? "Sprinting 6 requests…" : "Sprint 6 live requests"}
              </button>
            </div>

            <dl className="vitals-strip" aria-label="Live container telemetry">
              <div>
                <dt>Service</dt>
                <dd>{runtime.service}</dd>
              </div>
              <div>
                <dt>Exec env</dt>
                <dd>{runtime.execEnv}</dd>
              </div>
              <div>
                <dt>Mode</dt>
                <dd>{runtime.deployMode}</dd>
              </div>
              <div>
                <dt>Instance</dt>
                <dd>{runtime.instanceId} · #{runtime.requestsServed}</dd>
              </div>
              <div>
                <dt>Uptime</dt>
                <dd>{(runtime.uptimeMs / 1000).toFixed(1)}s</dd>
              </div>
              <div>
                <dt>Your beats</dt>
                <dd>{data.myBeats}</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="circ-band" aria-labelledby="bench-heading">
          <div className="circ-rail">
            <h2 id="bench-heading">gen1 vs gen2</h2>
            <p>
              Measured on 6 matched Cloud Run revisions (1 vCPU, 512 MiB,{" "}
              <code>us-central1</code>) running Vessel <code>0.2.0-alpha.19</code>.
            </p>
            <p className="rail-note">
              Gen1 runs inside gVisor; Gen2 runs a full Linux microVM. Blood&apos;s local Unix
              socket feels the difference immediately under burst traffic.
            </p>
          </div>

          <div className="circ-body">
            <div className="tab-row" role="tablist" aria-label="Benchmark view">
              {CLOUD_RUN_BENCHMARKS.map(tab => (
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
                return (
                  <div className="bar-row" key={bar.id} role="listitem">
                    <div className="bar-meta">
                      <span className="bar-label">
                        {bar.label}
                        <span className={`gen-tag gen-${bar.gen}`}>{bar.gen}</span>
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
                        {bar.value === 0 ? "0.00" : bar.value < 10 ? bar.value.toFixed(2) : Math.round(bar.value)} {bar.unit}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>

            <p className="chart-footnote">{activeTab.subnote}</p>

            <div className="rev-switcher">
              <span className="rev-switcher-label">Switch live revision</span>
              <div className="rev-links">
                {LIVE_ENDPOINTS.map(ep => (
                  <a
                    key={ep.mode}
                    href={ep.url}
                    className={runtime.deployMode === ep.mode ? "rev-link current" : "rev-link"}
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
              Fire 6 parallel requests against this exact container and inspect real{" "}
              <code>Server-Timing</code> splits alongside Cloud Run readiness checks.
            </p>
          </div>

          <div className="circ-body">
            <div className="check-list">
              <div className="check-item">
                <span className="check-dot ok" aria-hidden="true" />
                <div>
                  <strong>Port binding</strong>
                  <span>Vessel listening on <code>PORT={runtime.port}</code> via <code>--host 0.0.0.0</code></span>
                </div>
              </div>
              <div className="check-item">
                <span className={data.originMatches ? "check-dot ok" : "check-dot warn"} aria-hidden="true" />
                <div>
                  <strong>Origin &amp; CSRF protection</strong>
                  <span>
                    Observed <code>{data.observedOrigin}</code> ·{" "}
                    <code>VESSEL_ORIGIN={runtime.vesselOrigin ?? "(unset)"}</code>
                  </span>
                </div>
              </div>
              <div className="check-item">
                <span className={runtime.vesselAccessLog === "json" ? "check-dot ok" : "check-dot muted"} aria-hidden="true" />
                <div>
                  <strong>Cloud Logging JSON</strong>
                  <span><code>VESSEL_ACCESS_LOG={runtime.vesselAccessLog}</code></span>
                </div>
              </div>
              <div className="check-item">
                <span className="check-dot warn" aria-hidden="true" />
                <div>
                  <strong>GFE trace header cache bypass</strong>
                  <span>
                    Cloud Run injects <code>traceparent</code> + <code>x-cloud-trace-context</code>,
                    bypassing <code>X-Bless-Cache</code> (tracked in{" "}
                    <a href="https://github.com/handotdev/vessel/issues/30" target="_blank" rel="noreferrer">
                      handotdev/vessel#30
                    </a>
                    ).
                  </span>
                </div>
              </div>
            </div>

            <div className="sprint-panel">
              <div className="sprint-head">
                <span>Live <code>/api/probe</code> burst telemetry</span>
                <button
                  type="button"
                  className="btn-inline"
                  onClick={runLiveSprint}
                  disabled={runningBurst}
                >
                  {runningBurst ? "Running…" : samples.length ? "Run again" : "Run 6 requests"}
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
                        <td>{s.handlerMs} ms</td>
                        <td>{s.ingressMs} ms</td>
                        <td>{s.rttMs} ms</td>
                        <td>{s.instanceId}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="sprint-empty">
                  Hit &ldquo;Run 6 requests&rdquo; above to measure live server handler latency,
                  Blood IPC overhead, and instance reuse on this revision.
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="circ-band" aria-labelledby="deploy-heading">
          <div className="circ-rail">
            <h2 id="deploy-heading">deploy it</h2>
            <p>
              Clone <a href="https://github.com/taeold/vessel-cloud-run" target="_blank" rel="noreferrer">taeold/vessel-cloud-run</a> and
              ship any of the three modes with <code>VESSEL_ORIGIN</code> pre-wired on the first deploy.
            </p>
          </div>

          <div className="circ-body">
            <div className="tab-row" role="tablist" aria-label="Deploy mode">
              {(["node", "blood", "standalone"] as const).map(key => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={deployModeTab === key}
                  className={deployModeTab === key ? "tab-btn active" : "tab-btn"}
                  onClick={() => { setDeployModeTab(key); setCopied(false) }}
                >
                  {DEPLOY_COMMANDS[key].label}
                </button>
              ))}
            </div>

            <div className="cmd-box">
              <code>{DEPLOY_COMMANDS[deployModeTab].cmd}</code>
              <button type="button" className="btn-inline" onClick={copyCommand}>
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="chart-footnote">{DEPLOY_COMMANDS[deployModeTab].note}</p>

            <div className="probe-links">
              <Link href="/cached"><code>/cached</code> · 30s public loader cache probe</Link>
              <Link href="/static-page"><code>/static-page</code> · 0 B client JS prerendered HTML</Link>
              <Link href="/notes"><code>/notes</code> · Same-page POST action &amp; Secure cookie</Link>
              <a href="/api/probe"><code>/api/probe</code> · Raw headers &amp; runtime JSON</a>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

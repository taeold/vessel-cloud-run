import { useState } from "react"
import { Link, type LoadContext, type PageProps } from "vessel-react"
import { Afterglow, Header, useTheme } from "../lib/afterglow"
import { getRuntimeSnapshot } from "../lib/runtime.server"
import "./style.css"

export function load({ request }: LoadContext) {
  const runtime = getRuntimeSnapshot()
  const url = new URL(request.url)
  return {
    runtime,
    observedOrigin: url.origin,
    observedProtocol: url.protocol,
  }
}

export default function Page({ data }: PageProps<typeof load>) {
  const [stars, setStars] = useState(0)
  const [theme, toggleTheme, ready] = useTheme()
  const { runtime } = data

  return (
    <main className="starter" data-theme={theme} suppressHydrationWarning>
      <link rel="icon" href="/star.svg" />
      <title>Vessel on Cloud Run</title>
      <Afterglow theme={theme} stars={stars} />
      <Header theme={theme} toggle={toggleTheme} ready={ready} />
      <section className="hero-block">
        <h1>Vessel on <em>Cloud Run.</em></h1>
        <p>
          Blood + React SSR running on <code>{runtime.service}</code> · mode{" "}
          <code>{runtime.deployMode}</code>
        </p>
        <button disabled={!ready} onClick={() => setStars(n => n + 1)}>
          Add a star <span aria-live="polite">✦ {stars}</span>
        </button>

        <div className="meta-grid" aria-label="Runtime diagnostics">
          <div className="meta-card">
            <span className="meta-label">Revision</span>
            <strong>{runtime.revision}</strong>
          </div>
          <div className="meta-card">
            <span className="meta-label">Instance / Requests</span>
            <strong>{runtime.instanceId} · #{runtime.requestsServed}</strong>
          </div>
          <div className="meta-card">
            <span className="meta-label">Runtime</span>
            <strong>{runtime.runtimeLabel}</strong>
          </div>
          <div className="meta-card">
            <span className="meta-label">Observed Origin</span>
            <strong>{data.observedOrigin}</strong>
          </div>
          <div className="meta-card">
            <span className="meta-label">Boot / Uptime</span>
            <strong>{(runtime.uptimeMs / 1000).toFixed(1)}s</strong>
          </div>
          <div className="meta-card">
            <span className="meta-label">VESSEL_ORIGIN</span>
            <strong>{runtime.vesselOrigin ?? "(unset)"}</strong>
          </div>
        </div>

        <div className="lab-links">
          <Link className="lab-link" href="/cached">
            <strong>/cached</strong>
            <span>30s public loader cache &amp; GFE header test</span>
          </Link>
          <Link className="lab-link" href="/static-page">
            <strong>/static-page</strong>
            <span>Zero-JS prerendered page</span>
          </Link>
          <Link className="lab-link" href="/notes">
            <strong>/notes</strong>
            <span>Same-page POST action &amp; cookie test</span>
          </Link>
          <a className="lab-link" href="/api/probe">
            <strong>/api/probe</strong>
            <span>JSON headers, origin &amp; runtime dump</span>
          </a>
        </div>
      </section>
    </main>
  )
}

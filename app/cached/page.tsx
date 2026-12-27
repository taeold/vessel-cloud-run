import { Link, type PageProps } from "vessel-react"
import { getRuntimeSnapshot } from "../../lib/runtime.server"
import "../../lib/fonts.css"
import "../style.css"

export const cache = { seconds: 30 } as const

export function load() {
  const runtime = getRuntimeSnapshot()
  return {
    renderedAt: new Date().toISOString(),
    token: Math.random().toString(36).slice(2, 10),
    instanceId: runtime.instanceId,
    revision: runtime.revision,
    deployMode: runtime.deployMode,
    execEnv: runtime.execEnv,
  }
}

export default function CachedPage({ data }: PageProps<typeof load>) {
  return (
    <main className="subpage">
      <title>Cached Loader · Circulation</title>
      <h1>Public Loader Cache Probe</h1>
      <p>
        This route exports <code>cache = &#123; seconds: 30 &#125;</code>. Reload within 30 seconds
        in a cookieless session and inspect the <code>X-Bless-Cache</code> header. On Cloud Run
        today, Google Frontend&apos;s <code>traceparent</code> and <code>x-cloud-trace-context</code>{" "}
        headers trigger <code>X-Bless-Cache: bypass</code> (tracked in{" "}
        <a href="https://github.com/handotdev/vessel/issues/30" target="_blank" rel="noreferrer">
          handotdev/vessel#30
        </a>
        ).
      </p>
      <dl className="kv-list">
        <div><dt>Cache token</dt><dd><code>{data.token}</code></dd></div>
        <div><dt>Rendered at</dt><dd><code>{data.renderedAt}</code></dd></div>
        <div><dt>Instance</dt><dd><code>{data.instanceId}</code></dd></div>
        <div><dt>Revision</dt><dd><code>{data.revision}</code></dd></div>
        <div><dt>Mode / Exec env</dt><dd><code>{data.deployMode} · {data.execEnv}</code></dd></div>
      </dl>
      <p className="back-row"><Link href="/">← Back to Circulation</Link></p>
    </main>
  )
}

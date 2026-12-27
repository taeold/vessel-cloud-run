import { Link, type PageProps } from "vessel-react"
import { getRuntimeSnapshot } from "../../lib/runtime.server"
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
  }
}

export default function CachedPage({ data }: PageProps<typeof load>) {
  return (
    <main className="subpage">
      <title>Cached Loader · Vessel on Cloud Run</title>
      <p className="eyebrow">export const cache = &#123; seconds: 30 &#125;</p>
      <h1>Public Loader Cache Probe</h1>
      <p>
        Reload within 30 seconds in a cookieless session and check the <code>X-Bless-Cache</code>{" "}
        response header. If the token stays fixed, Vessel reused the cached loader result behind
        Cloud Run&apos;s proxy.
      </p>
      <dl className="kv-list">
        <div><dt>Cache token</dt><dd><code>{data.token}</code></dd></div>
        <div><dt>Rendered at</dt><dd><code>{data.renderedAt}</code></dd></div>
        <div><dt>Instance</dt><dd><code>{data.instanceId}</code></dd></div>
        <div><dt>Revision</dt><dd><code>{data.revision}</code></dd></div>
        <div><dt>Mode</dt><dd><code>{data.deployMode}</code></dd></div>
      </dl>
      <p className="back-row"><Link href="/">← Back home</Link></p>
    </main>
  )
}

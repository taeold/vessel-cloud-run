import "../style.css"

export const prerender = true

export default function StaticPage() {
  return (
    <main className="subpage">
      <title>Zero-JS Prerendered · Vessel on Cloud Run</title>
      <p className="eyebrow">export const prerender = true</p>
      <h1>Zero-JS Prerendered Route</h1>
      <p>
        This page has no React hooks and no client navigation imports, and opts into{" "}
        <code>prerender = true</code>. Vessel omits client hydration JavaScript completely and lets
        Blood serve the built HTML directly without waking the renderer on clean anonymous requests.
      </p>
      <p className="back-row"><a href="/">← Back home</a></p>
    </main>
  )
}

import "../../lib/fonts.css"
import "../style.css"

export const prerender = true

export default function StaticPage() {
  return (
    <main className="subpage">
      <title>Zero-JS Prerendered · Circulation</title>
      <h1>Zero-JS Prerendered Route</h1>
      <p>
        This page has no React hooks and no client router imports, and opts into{" "}
        <code>export const prerender = true</code>. Vessel omits hydration JavaScript completely (
        <code>0 B</code> browser JS per <code>vessel explain /static-page</code>) and builds a
        pre-rendered HTML archive for anonymous reads.
      </p>
      <p className="back-row"><a href="/">← Back to Circulation</a></p>
    </main>
  )
}

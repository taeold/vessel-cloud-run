import { Link, type ActionContext, type LoadContext, type PageProps } from "vessel-react"
import { getRuntimeSnapshot } from "../../lib/runtime.server"
import "../../lib/fonts.css"
import "../style.css"

function parseCookieNote(cookieHeader: string): string {
  const match = cookieHeader.match(/(?:^|;\s*)vessel_note=([^;]+)/)
  if (!match) return ""
  try {
    return decodeURIComponent(match[1])
  } catch {
    return ""
  }
}

export function load({ request }: LoadContext) {
  const runtime = getRuntimeSnapshot()
  const url = new URL(request.url)
  const note = parseCookieNote(request.headers.get("cookie") ?? "")
  return {
    note,
    origin: url.origin,
    protocol: url.protocol,
    revision: runtime.revision,
    instanceId: runtime.instanceId,
    deployMode: runtime.deployMode,
    execEnv: runtime.execEnv,
  }
}

export function action({ formData, headers, request }: ActionContext) {
  const raw = (formData.get("note") ?? "").trim()
  if (!raw || raw.length > 140) {
    return { error: "Enter a note between 1 and 140 characters." }
  }
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : ""
  headers.append(
    "Set-Cookie",
    `vessel_note=${encodeURIComponent(raw)}; HttpOnly; Path=/; SameSite=Lax${secure}`,
  )
}

export default function NotesPage({ data, actionData, pending }: PageProps<typeof load, typeof action>) {
  return (
    <main className="subpage">
      <title>Form Action · Circulation</title>
      <h1>Cloud Run Form Action Probe</h1>
      <p>
        Submitting this form verifies Vessel&apos;s same-origin POST protection behind Cloud Run&apos;s
        TLS terminator (<code>VESSEL_ORIGIN</code>) and sets an <code>HttpOnly</code> cookie (with{" "}
        <code>Secure</code> when <code>request.url</code> resolves to <code>https:</code>).
      </p>
      <dl className="kv-list">
        <div><dt>Saved note (cookie)</dt><dd><code>{data.note || "(none yet)"}</code></dd></div>
        <div><dt>Observed origin</dt><dd><code>{data.origin}</code></dd></div>
        <div><dt>Protocol</dt><dd><code>{data.protocol}</code></dd></div>
        <div><dt>Instance / Env</dt><dd><code>{data.instanceId} ({data.deployMode} · {data.execEnv})</code></dd></div>
      </dl>
      <form method="post" className="note-form">
        <label htmlFor="note-input">Update cookie note</label>
        <div className="note-row">
          <input
            id="note-input"
            name="note"
            type="text"
            defaultValue={data.note}
            placeholder="e.g. Blood runs through Vessels on Cloud Run"
            maxLength={140}
          />
          <button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save note"}
          </button>
        </div>
        {actionData?.error && <p className="form-error" role="alert">{actionData.error}</p>}
      </form>
      <p className="back-row"><Link href="/">← Back to Circulation</Link></p>
    </main>
  )
}

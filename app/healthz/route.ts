import { getRuntimeSnapshot } from "../../lib/runtime.server"

export function GET() {
  const runtime = getRuntimeSnapshot()
  return Response.json({
    ok: true,
    service: runtime.service,
    revision: runtime.revision,
    instanceId: runtime.instanceId,
    deployMode: runtime.deployMode,
    uptimeMs: runtime.uptimeMs,
  })
}

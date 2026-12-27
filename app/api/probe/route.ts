import { getRuntimeSnapshot } from "../../../lib/runtime.server"

export function GET(request: Request, ctx: { requestId?: string }) {
  const url = new URL(request.url)
  const headers: Record<string, string> = {}
  request.headers.forEach((value, key) => {
    headers[key] = value
  })
  return Response.json({
    ok: true,
    url: request.url,
    origin: url.origin,
    protocol: url.protocol,
    requestId: ctx?.requestId ?? null,
    headers,
    runtime: getRuntimeSnapshot(),
  })
}

const bootedAt = new Date()
const bootMs = Date.now()
const instanceId = Math.random().toString(36).slice(2, 10)
let requestCounter = 0
let pulseCounter = 0
let lastPulseAt: string | null = null

function env(key: string): string | null {
  try {
    return typeof process !== "undefined" && process.env ? (process.env[key] ?? null) : null
  } catch {
    return null
  }
}

export function recordPulse() {
  pulseCounter += 1
  lastPulseAt = new Date().toISOString()
  return { pulseCounter, lastPulseAt }
}

export function getRuntimeSnapshot() {
  requestCounter += 1

  return {
    instanceId,
    bootedAt: bootedAt.toISOString(),
    uptimeMs: Date.now() - bootMs,
    requestsServed: requestCounter,
    pulseCount: pulseCounter,
    lastPulseAt,
    service: env("K_SERVICE") ?? "local",
    revision: env("K_REVISION") ?? "local-dev",
    configuration: env("K_CONFIGURATION") ?? "local",
    execEnv: env("EXEC_ENV") ?? "local",
    port: env("PORT") ?? "default",
    vesselOrigin: env("VESSEL_ORIGIN"),
    vesselAccessLog: env("VESSEL_ACCESS_LOG") ?? "off",
    deployMode: env("DEPLOY_MODE") ?? "local",
    runtimeLabel: env("RUNTIME_LABEL") ?? "node-dev",
  }
}

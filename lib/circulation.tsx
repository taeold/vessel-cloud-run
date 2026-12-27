import { useEffect, useRef } from "react"

type Branch = {
  points: Array<{ x: number; y: number }>
  width: number
  phaseOffset: number
  depth: number
}

function buildVascularTree(w: number, h: number): Branch[] {
  const cx = w * 0.74
  const cy = h * 0.5
  const branches: Branch[] = []

  // Seeded deterministic PRNG so vessels look organic yet stable across resizes
  let seed = 918273
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)

  function grow(
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    depth: number,
    phaseOffset: number,
  ) {
    const steps = 14
    const pts: Array<{ x: number; y: number }> = [{ x, y }]
    let curX = x
    let curY = y
    let curAngle = angle
    const seg = length / steps

    for (let i = 1; i <= steps; i++) {
      curAngle += (rand() - 0.5) * 0.28
      curX += Math.cos(curAngle) * seg
      curY += Math.sin(curAngle) * seg
      pts.push({ x: curX, y: curY })

      if (depth < 3 && (i === 5 || i === 10) && rand() > 0.22) {
        const forkDir = rand() > 0.5 ? 1 : -1
        grow(
          curX,
          curY,
          curAngle + forkDir * (0.34 + rand() * 0.36),
          length * (0.58 + rand() * 0.16),
          width * 0.62,
          depth + 1,
          phaseOffset + i * 0.032,
        )
      }
    }

    branches.push({ points: pts, width, phaseOffset, depth })
  }

  // Primary arterial trunks radiating from the heart node across the hero
  const trunks = [
    { angle: Math.PI, len: w * 0.68, width: 3.1 },
    { angle: Math.PI - 0.36, len: w * 0.56, width: 2.6 },
    { angle: Math.PI + 0.34, len: w * 0.58, width: 2.7 },
    { angle: -Math.PI * 0.56, len: h * 0.62, width: 2.2 },
    { angle: Math.PI * 0.56, len: h * 0.62, width: 2.2 },
    { angle: -0.35, len: w * 0.28, width: 2.3 },
    { angle: 0.42, len: w * 0.28, width: 2.3 },
  ]

  for (const t of trunks) {
    grow(cx, cy, t.angle, t.len, t.width, 0, 0)
  }

  return branches
}

// Double-peak cardiac waveform (lub-dub) over a normalized 0..1 cycle
function cardiacWave(phase: number): number {
  const p = ((phase % 1) + 1) % 1
  const lub = Math.exp(-Math.pow((p - 0.12) / 0.045, 2))
  const dub = 0.62 * Math.exp(-Math.pow((p - 0.26) / 0.055, 2))
  return Math.min(1, lub + dub)
}

export function CirculationCanvas({ surgeTrigger }: { surgeTrigger: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const surgesRef = useRef<number[]>([])

  useEffect(() => {
    if (surgeTrigger > 0) {
      surgesRef.current.push(performance.now())
      if (surgesRef.current.length > 8) surgesRef.current.shift()
    }
  }, [surgeTrigger])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    let raf = 0
    let width = 0
    let height = 0
    let branches: Branch[] = []

    function setup() {
      const rect = canvas!.getBoundingClientRect()
      width = Math.max(320, rect.width)
      height = Math.max(280, rect.height)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas!.width = Math.round(width * dpr)
      canvas!.height = Math.round(height * dpr)
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
      branches = buildVascularTree(width, height)
    }

    function drawFrame(now: number) {
      const c = ctx!
      c.clearRect(0, 0, width, height)

      const cx = width * 0.74
      const cy = height * 0.5
      // ~68 BPM resting heartbeat
      const baseCycle = (now / 1000) * 1.13
      const beat = reduced.matches ? 0.35 : cardiacWave(baseCycle)

      // Active manual/request surges (travel outward over 1.3s)
      const activeSurges = surgesRef.current
        .map(t => (now - t) / 1300)
        .filter(p => p >= 0 && p <= 1.25)

      let manualBoost = 0
      for (const s of activeSurges) {
        if (s < 0.25) manualBoost = Math.max(manualBoost, 1 - s / 0.25)
      }
      const totalBeat = Math.min(1.4, beat + manualBoost * 0.85)

      // Subtle deep arterial ambient pool around the heart
      const haloR = Math.min(width, height) * (0.48 + totalBeat * 0.08)
      const grad = c.createRadialGradient(cx, cy, 4, cx, cy, haloR)
      grad.addColorStop(0, `rgba(220, 31, 58, ${0.22 + totalBeat * 0.16})`)
      grad.addColorStop(0.35, `rgba(145, 14, 36, ${0.09 + totalBeat * 0.07})`)
      grad.addColorStop(1, "rgba(9, 9, 9, 0)")
      c.fillStyle = grad
      c.fillRect(0, 0, width, height)

      // Draw vascular branches with traveling systolic pulse luminance
      c.lineCap = "round"
      c.lineJoin = "round"

      for (const b of branches) {
        const pts = b.points
        if (pts.length < 2) continue

        // Base dark vessel body
        c.beginPath()
        c.moveTo(pts[0].x, pts[0].y)
        for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y)
        c.lineWidth = b.width
        c.strokeStyle = b.depth === 0 ? "rgba(128, 18, 36, 0.52)" : "rgba(110, 16, 32, 0.34)"
        c.stroke()

        // Segment-by-segment traveling blood wave
        for (let i = 0; i < pts.length - 1; i++) {
          const dist = b.phaseOffset + (i / pts.length) * 0.42
          let energy = reduced.matches ? 0.2 : cardiacWave(baseCycle - dist) * 0.72

          for (const s of activeSurges) {
            const waveDist = Math.abs(s - dist * 1.15)
            if (waveDist < 0.16) {
              energy = Math.min(1.3, energy + (1 - waveDist / 0.16) * 1.05)
            }
          }

          if (energy < 0.08) continue
          c.beginPath()
          c.moveTo(pts[i].x, pts[i].y)
          c.lineTo(pts[i + 1].x, pts[i + 1].y)
          c.lineWidth = b.width * (0.75 + energy * 0.55)
          const alpha = Math.min(0.95, 0.14 + energy * 0.78)
          c.strokeStyle = energy > 0.85
            ? `rgba(255, 92, 116, ${alpha})`
            : `rgba(220, 31, 58, ${alpha})`
          c.stroke()
        }
      }

      // Stylized anatomical cardiac core (layered pulsing chambers)
      const rCore = 15 + totalBeat * 5.5
      c.save()
      c.translate(cx, cy)

      // Outer systolic ring ripples on surge
      for (const s of activeSurges) {
        if (s > 0.9) continue
        c.beginPath()
        c.arc(0, 0, 18 + s * 150, 0, Math.PI * 2)
        c.strokeStyle = `rgba(255, 64, 92, ${(1 - s / 0.9) * 0.55})`
        c.lineWidth = 1.6 * (1 - s / 0.9) + 0.4
        c.stroke()
      }

      // Inner myocardium glow
      const coreGrad = c.createRadialGradient(-3, -3, 2, 0, 0, rCore * 1.9)
      coreGrad.addColorStop(0, "#ff687d")
      coreGrad.addColorStop(0.42, "#dc1f3a")
      coreGrad.addColorStop(1, "rgba(120, 10, 28, 0)")
      c.fillStyle = coreGrad
      c.beginPath()
      c.arc(0, 0, rCore * 1.9, 0, Math.PI * 2)
      c.fill()

      // Solid crimson drop/chamber center
      c.beginPath()
      c.moveTo(0, -rCore * 1.15)
      c.bezierCurveTo(rCore * 0.9, -rCore * 0.1, rCore * 1.05, rCore * 0.85, 0, rCore * 1.1)
      c.bezierCurveTo(-rCore * 1.05, rCore * 0.85, -rCore * 0.9, -rCore * 0.1, 0, -rCore * 1.15)
      c.fillStyle = totalBeat > 0.9 ? "#ff4662" : "#dc1f3a"
      c.fill()
      c.restore()

      if (!reduced.matches) {
        raf = requestAnimationFrame(drawFrame)
      }
    }

    setup()
    const ro = new ResizeObserver(() => {
      setup()
      if (reduced.matches) drawFrame(performance.now())
    })
    ro.observe(canvas)
    raf = requestAnimationFrame(drawFrame)

    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [])

  return <canvas ref={canvasRef} className="circulation-canvas" aria-hidden="true" />
}

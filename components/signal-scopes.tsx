"use client"

import { Fragment, useEffect, useRef, useState } from "react"
import { useMotionOn } from "@/components/motion"
import type { Signal } from "@/lib/data"

/*
  Six instrument screens, one per entry in `signals` (lib/data.ts). Each draws its problem in a 320 × 180
  box: a radar chirp over its noisy copy, a balance sliding under the stress line, Arabic getting its
  punctuation back, a drone sweeping a grid, a causal attention map, and a junction that gives green to
  its longest queue. They are illustrations, not challenge data. The parent sizes the screen
  (`.scope-screen`), which is also the size container the Arabic line reads.
  Every screen holds a finished still frame when motion is off.
*/

export function SignalScope({ kind }: { kind: Signal["id"] }) {
  switch (kind) {
    case "radar":
      return <Radar />
    case "money":
      return <Money />
    case "arabic":
      return <Arabic />
    case "drone":
      return <Drone />
    case "llm":
      return <Attention />
    case "traffic":
      return <Junction />
  }
}

// Deterministic noise, so the server and the browser draw the same picture
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const css = (vars: Record<string, string | number>) => vars as React.CSSProperties

function Graticule() {
  return (
    <g className="sc-grid">
      {Array.from({ length: 9 }, (_, i) => (
        <line key={`x${i}`} x1={(i + 1) * 32} x2={(i + 1) * 32} y1={0} y2={180} />
      ))}
      {Array.from({ length: 5 }, (_, i) => (
        <line key={`y${i}`} x1={0} x2={320} y1={(i + 1) * 30} y2={(i + 1) * 30} />
      ))}
    </g>
  )
}

/* Radar: a train of linear chirps (frequency rising through each pulse), drawn clean over the same
   pulses as received, in noise. The pattern repeats every 160 units, so it scrolls without a seam. */
const CY = 90
const PERIOD = 160
function chirp(x: number) {
  const t = (x % PERIOD) - 30
  if (t < 0 || t > 100) return 0
  const r = Math.min(1, t / 9, (100 - t) / 9)
  return r * r * (3 - 2 * r) * Math.sin(2 * Math.PI * (0.03 * t + (0.16 * t * t) / 200))
}
const CHIRP_D = (() => {
  const pts: string[] = []
  for (let k = 0; k < 3; k++) {
    const o = k * PERIOD
    pts.push(`${o} ${CY}`, `${o + 30} ${CY}`)
    for (let t = 0.75; t < 100; t += 0.75) pts.push(`${(o + 30 + t).toFixed(1)} ${(CY - 54 * chirp(o + 30 + t)).toFixed(1)}`)
    pts.push(`${o + 130} ${CY}`)
  }
  pts.push(`${3 * PERIOD} ${CY}`)
  return "M" + pts.join("L")
})()
const NOISY_D = (() => {
  const rand = mulberry32(7)
  const noise = Array.from({ length: PERIOD / 2 }, () => rand() + rand() + rand() - 1.5)
  const pts: string[] = []
  for (let x = 0; x <= 3 * PERIOD; x += 2) pts.push(`${x} ${(CY - 46 * chirp(x) + 26 * noise[(x % PERIOD) / 2]).toFixed(1)}`)
  return "M" + pts.join("L")
})()

function Radar() {
  return (
    <svg viewBox="0 0 320 180" className="sc" aria-hidden="true">
      <Graticule />
      <g className="sc-scroll">
        <path d={NOISY_D} className="sc-faint" />
        <path d={CHIRP_D} className="sc-trace" />
      </g>
    </svg>
  )
}

/* Mobile money: thirty days of one customer's balance, drifting under the stress line on day 25 */
const BAL = [
  0.62, 0.66, 0.6, 0.57, 0.58, 0.52, 0.55, 0.5, 0.47, 0.49, 0.62, 0.57, 0.53, 0.5, 0.46, 0.48, 0.43, 0.4, 0.42, 0.38, 0.47,
  0.42, 0.37, 0.33, 0.29, 0.31, 0.26, 0.24, 0.27, 0.22,
]
const bx = (i: number) => 20 + (i * 280) / (BAL.length - 1)
const by = (v: number) => 160 - v * 140
const BAL_D = "M" + BAL.map((v, i) => `${bx(i).toFixed(1)} ${by(v).toFixed(1)}`).join("L")
const BAL_AREA = `${BAL_D}L300 160L20 160Z`
const STRESS = by(0.3)
const HIT = BAL.findIndex((v) => v < 0.3)

function Money() {
  return (
    <svg viewBox="0 0 320 180" className="sc" aria-hidden="true">
      <path d={BAL_AREA} className="sc-area" />
      <path d={BAL_D} className="sc-trace" />
      {/* Slides off to the right as the month is plotted; with motion off it is never there */}
      <rect x="12" y="6" width="300" height="164" className="sc-cover" />
      <Graticule />
      <line x1="0" x2="320" y1={STRESS} y2={STRESS} className="sc-threshold" />
      <text x="312" y={STRESS - 7} textAnchor="end" className="sc-note">
        stress line
      </text>
      <g transform={`translate(${bx(HIT).toFixed(1)} ${by(BAL[HIT]).toFixed(1)})`}>
        <circle r="9" className="sc-ring" />
        <circle r="3.5" className="sc-hit" />
      </g>
    </svg>
  )
}

/* Arabic: one exchange, its punctuation marks dropping back in one by one, in amber */
const AR: [string, string][] = [
  ["سألتني أمي", ":"],
  [" هل وصلت الرسالة", "؟"],
  [" قلت", ":"],
  [" نعم", "،"],
  [" وصلت قبل ساعة", "."],
]

function Arabic() {
  return (
    <div className="sc sc-ar" aria-hidden="true">
      <svg viewBox="0 0 320 180" preserveAspectRatio="none" className="sc">
        <Graticule />
      </svg>
      <p lang="ar" dir="rtl" className="sc-ar-text">
        {AR.map(([words, mark], k) => (
          <Fragment key={k}>
            {words}
            <span className="sc-mark" style={css({ "--k": k })}>
              {mark}
            </span>
          </Fragment>
        ))}
      </p>
    </div>
  )
}

/* Drone rescue: a 13 × 7 map with walls and rubble; the drone flies a route that reaches three survivors */
const cellX = (c: number) => 28 + 22 * c
const cellY = (r: number) => 24 + 22 * r
const ROUTE = "M28 156H94V112H138V46H160V68H226V112H248H292V24"
const BLOCKED = [
  [4, 0], [4, 1], [4, 2], [4, 3], [8, 3], [8, 4], [8, 5], [8, 6], [2, 5], [6, 5], [10, 1], [11, 1],
]
// Where each survivor sits along the route, as a share of its 24 cells
const PEOPLE = [
  { c: 6, r: 1, at: 11 / 24 },
  { c: 10, r: 4, at: 18 / 24 },
  { c: 12, r: 0, at: 1 },
]
const FLY = 0.8
const LOOP = "7s"

function Drone() {
  const motion = useMotionOn()
  return (
    <svg viewBox="0 0 320 180" className="sc" aria-hidden="true">
      {Array.from({ length: 13 * 7 }, (_, i) => (
        <circle key={i} cx={cellX(i % 13)} cy={cellY(Math.floor(i / 13))} r="1" className="sc-dot" />
      ))}
      {BLOCKED.map(([c, r]) => (
        <rect key={`${c}-${r}`} x={cellX(c) - 9} y={cellY(r) - 9} width="18" height="18" rx="2" className="sc-wall" />
      ))}
      <path d={ROUTE} pathLength={1} className="sc-route" strokeDasharray={motion ? 1 : undefined}>
        {motion ? <animate attributeName="stroke-dashoffset" values="1;0;0" keyTimes={`0;${FLY};1`} dur={LOOP} repeatCount="indefinite" /> : null}
      </path>
      {PEOPLE.map((p) => {
        const t = p.at * FLY
        return (
          <g key={`${p.c}-${p.r}`} transform={`translate(${cellX(p.c)} ${cellY(p.r)})`}>
            <circle r="6.5" className="sc-person-ring" />
            <circle r="3.2" className="sc-person" fillOpacity={motion ? 0 : 1}>
              {motion ? (
                <animate attributeName="fill-opacity" values="0;0;1;1" keyTimes={`0;${t.toFixed(3)};${(t + 0.012).toFixed(3)};1`} dur={LOOP} repeatCount="indefinite" />
              ) : null}
            </circle>
          </g>
        )
      })}
      <g className="sc-drone" transform={motion ? undefined : `translate(${cellX(12)} ${cellY(0)})`}>
        {motion ? <animateMotion path={ROUTE} keyPoints="0;1;1" keyTimes={`0;${FLY};1`} calcMode="linear" dur={LOOP} repeatCount="indefinite" /> : null}
        <line x1="-4.6" y1="-4.6" x2="4.6" y2="4.6" />
        <line x1="-4.6" y1="4.6" x2="4.6" y2="-4.6" />
        {[
          [-4.6, -4.6], [4.6, -4.6], [-4.6, 4.6], [4.6, 4.6],
        ].map(([x, y]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r="2.8" />
        ))}
        <circle r="2.1" className="sc-drone-body" />
      </g>
    </svg>
  )
}

/* Language models: a causal attention map, ten tokens wide. Each row may only look back, so the upper
   triangle stays empty; three heads take turns (previous token, first token, recent tokens). */
const NT = 10
const HEADS = (() => {
  const rand = mulberry32(42)
  const make = (f: (i: number, j: number) => number) =>
    Array.from({ length: NT }, (_, i) => {
      const w = Array.from({ length: i + 1 }, (_, j) => f(i, j) * (0.8 + 0.4 * rand()))
      const m = Math.max(...w)
      return w.map((v) => +(0.1 + 0.9 * (v / m)).toFixed(2))
    })
  return [
    make((i, j) => (j === i - 1 ? 1 : j === i ? 0.4 : 0.07)),
    make((i, j) => (j === 0 ? 1 : j === i ? 0.55 : 0.1)),
    make((i, j) => Math.exp(-(i - j) / 1.7)),
  ]
})()
const AX = 91
const AY = 21
const PITCH = 14
const CELL = 12

function Attention() {
  return (
    <svg viewBox="0 0 320 180" className="sc" aria-hidden="true">
      <Graticule />
      {Array.from({ length: NT }, (_, i) =>
        Array.from({ length: NT - i - 1 }, (_, k) => {
          const j = i + 1 + k
          return <rect key={`${i}-${j}`} x={AX + j * PITCH} y={AY + i * PITCH} width={CELL} height={CELL} rx="2" className="sc-masked" />
        }),
      )}
      {HEADS.map((rows, h) => (
        <g key={h} className="sc-head" style={css({ "--h": h })}>
          {rows.map((row, i) =>
            row.map((v, j) => (
              <rect key={`${i}-${j}`} x={AX + j * PITCH} y={AY + i * PITCH} width={CELL} height={CELL} rx="2" className="sc-cell" fillOpacity={v} />
            )),
          )}
        </g>
      ))}
      <rect x={AX - 9} y={AY} width="3" height={CELL} rx="1.5" className="sc-query" />
    </svg>
  )
}

/* Traffic: a junction on the left-hand side of the road, as in Hyderabad. Cars arrive at random; the
   controller counts each queue (the numbers) and gives green to the longest one. */
type Queue = number[]
type Jn = { queues: Queue[]; leaving: { id: number; arm: number; age: number }[]; green: number; held: number; next: number }
const CAP = [8, 8, 5, 5]
const RATE = [0.3, 0.22, 0.14, 0.17]
// Approaches: 0 from the west, 1 from the east, 2 from the north, 3 from the south
const slot = (arm: number, k: number): [number, number] =>
  arm === 0 ? [134 - 13 * k, 81] : arm === 1 ? [186 + 13 * k, 99] : arm === 2 ? [169, 64 - 13 * k] : [151, 116 + 13 * k]
const EXIT: [number, number][] = [
  [340, 81], [-20, 99], [169, 200], [151, -20],
]
const STOP_LINES = [
  { x1: 142, y1: 72, x2: 142, y2: 90 },
  { x1: 178, y1: 90, x2: 178, y2: 108 },
  { x1: 160, y1: 72, x2: 178, y2: 72 },
  { x1: 142, y1: 108, x2: 160, y2: 108 },
]
const COUNTS: { x: number; y: number; a: "start" | "end" }[] = [
  { x: 136, y: 66, a: "end" },
  { x: 184, y: 120, a: "start" },
  { x: 184, y: 64, a: "start" },
  { x: 136, y: 122, a: "end" },
]
const START: Jn = { queues: [[1, 2, 3, 4], [5, 6], [7], [8, 9, 10]], leaving: [], green: 0, held: 2, next: 11 }

function stepJunction(prev: Jn): Jn {
  const queues = prev.queues.map((q) => [...q])
  let { green, held, next } = prev
  const leaving = prev.leaving.map((c) => ({ ...c, age: c.age + 1 })).filter((c) => c.age < 3)
  queues.forEach((q, arm) => {
    if (q.length < CAP[arm] && Math.random() < RATE[arm]) q.push(next++)
  })
  held++
  let longest = 0
  queues.forEach((q, arm) => {
    if (q.length > queues[longest].length) longest = arm
  })
  const switchNow =
    held >= 3 && longest !== green && queues[longest].length > 0 && (queues[green].length === 0 || queues[longest].length >= queues[green].length + 3 || held >= 9)
  if (switchNow) {
    green = longest
    held = 0
  }
  if (held >= 1 && queues[green].length) leaving.push({ id: queues[green].shift()!, arm: green, age: 0 })
  return { queues, leaving, green, held, next }
}

function Junction() {
  const motion = useMotionOn()
  const [jn, setJn] = useState(START)
  const ref = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!motion || !el) {
      setJn(START)
      return
    }
    let visible = false
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
    })
    io.observe(el)
    const id = window.setInterval(() => {
      if (visible && !document.hidden) setJn(stepJunction)
    }, 560)
    return () => {
      window.clearInterval(id)
      io.disconnect()
    }
  }, [motion])

  const car = (id: number, arm: number, [x, y]: [number, number], gone = false) => {
    const across = arm < 2
    return (
      <rect
        key={id}
        x={across ? -5 : -3}
        y={across ? -3 : -5}
        width={across ? 10 : 6}
        height={across ? 6 : 10}
        rx="1.5"
        className="sc-car"
        data-gone={gone || undefined}
        style={{ transform: `translate(${x}px, ${y}px)` }}
      />
    )
  }

  return (
    <svg ref={ref} viewBox="0 0 320 180" className="sc" aria-hidden="true">
      <rect x="0" y="72" width="320" height="36" className="sc-road" />
      <rect x="142" y="0" width="36" height="180" className="sc-road" />
      <path d="M0 90H142M178 90H320M160 0V72M160 108V180" className="sc-lane" />
      {STOP_LINES.map((l, arm) => (
        <line key={arm} {...l} className="sc-light" data-go={arm === jn.green || undefined} />
      ))}
      {/* One list, so a car keeps its element (and slides) when it leaves its queue */}
      <g>
        {[
          ...jn.queues.flatMap((q, arm) => q.map((id, k) => car(id, arm, slot(arm, k)))),
          ...jn.leaving.map((c) => car(c.id, c.arm, EXIT[c.arm], true)),
        ]}
      </g>
      {jn.queues.map((q, arm) => (
        <text key={arm} x={COUNTS[arm].x} y={COUNTS[arm].y} textAnchor={COUNTS[arm].a} className="sc-count">
          {q.length}
        </text>
      ))}
    </svg>
  )
}

"use client"

import { ArrowDownRight } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { useMotionOn } from "@/components/motion"
import { SignalScope } from "@/components/signal-scopes"
import { signals, type Signal } from "@/lib/data"

const ledClass = { 1: "led-gold", 2: "led-silver", 3: "led-bronze" } as const
const ordinal = { 1: "1st", 2: "2nd", 3: "3rd" } as const
const css = (vars: Record<string, string | number>) => vars as React.CSSProperties

// The dial: six stations spread evenly, a little in from each end
const N = signals.length
const EDGE = 0.08
const GAP = (1 - 2 * EDGE) / (N - 1)
const at = (i: number) => EDGE + i * GAP
const nearestTo = (p: number) => Math.min(N - 1, Math.max(0, Math.round((p - EDGE) / GAP)))
const smoothstep = (t: number) => t * t * (3 - 2 * t)
/** How clearly a station comes through with the needle at p: 1 on it, 0 halfway to the next one */
const strength = (p: number) => 1 - smoothstep(Math.min(1, Math.max(0, (Math.abs(p - at(nearestTo(p))) / GAP - 0.04) / 0.38)))
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeOut = (t: number) => 1 - (1 - t) ** 3
const STEP: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, PageUp: 1, ArrowLeft: -1, ArrowDown: -1, PageDown: -1 }
const DWELL = 6500
const TICKS = 81

/**
 * About, as a radio dial. Six problems sit on it as stations. Between them the screen is static; on a
 * station the static clears into that problem's own picture. The needle tunes in once the dial scrolls
 * into view, then moves to the next station every few seconds until someone drags it, clicks a station or
 * uses the arrow keys. Hovering holds it.
 */
export function About() {
  const motion = useMotionOn()
  const rootRef = useRef<HTMLDivElement>(null)
  const dialRef = useRef<HTMLDivElement>(null)
  const [station, setStation] = useState(0)
  const [ready, setReady] = useState(false)
  const pos = useRef(at(0))
  const level = useRef(1)
  const shown = useRef(0)
  const target = useRef(0)
  const raf = useRef(0)
  const lastMove = useRef(0)
  const touched = useRef(false)
  const held = useRef(false)
  const drag = useRef<{ id: number; x: number; moved: boolean } | null>(null)

  // The needle and the clarity are CSS variables written straight to the DOM; React only hears about
  // the station changing, which happens out of sight, halfway between two stations
  const apply = useCallback((p: number) => {
    pos.current = p
    level.current = strength(p)
    const el = rootRef.current
    if (el) {
      el.style.setProperty("--p", p.toFixed(4))
      el.style.setProperty("--s", level.current.toFixed(3))
    }
    const n = nearestTo(p)
    if (n !== shown.current) {
      shown.current = n
      setStation(n)
    }
  }, [])

  const glide = useCallback(
    (to: number, dur: number, ease = easeInOut) => {
      cancelAnimationFrame(raf.current)
      target.current = nearestTo(to)
      lastMove.current = performance.now()
      if (dur <= 0) {
        apply(to)
        return
      }
      const from = pos.current
      const start = performance.now()
      const frame = (now: number) => {
        const t = Math.min(1, (now - start) / dur)
        apply(from + (to - from) * ease(t))
        if (t < 1) raf.current = requestAnimationFrame(frame)
        else lastMove.current = performance.now()
      }
      raf.current = requestAnimationFrame(frame)
    },
    [apply],
  )

  useEffect(() => {
    setReady(true)
    const el = rootRef.current
    if (!el) return
    if (!motion) {
      cancelAnimationFrame(raf.current)
      apply(at(target.current))
      return
    }
    // Park the needle between two stations, in static, until the dial comes into view
    let tunedIn = touched.current
    if (!tunedIn) apply(at(0) + GAP * 0.46)
    let visible = false
    let wait = 0
    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting
        if (visible && !tunedIn) {
          tunedIn = true
          wait = window.setTimeout(() => {
            if (!touched.current) glide(at(0), 1700, easeOut)
          }, 350)
        }
      },
      { threshold: 0.45 },
    )
    io.observe(el)
    // Then visit the stations in turn, back and forth, until the visitor takes over
    let dir = 1
    const timer = window.setInterval(() => {
      if (!tunedIn || touched.current || held.current || !visible || document.hidden) return
      if (performance.now() - lastMove.current < DWELL) return
      let n = target.current + dir
      if (n < 0 || n >= N) {
        dir = -dir
        n = target.current + dir
      }
      glide(at(n), 1300)
    }, 400)
    return () => {
      io.disconnect()
      window.clearInterval(timer)
      window.clearTimeout(wait)
      cancelAnimationFrame(raf.current)
    }
  }, [motion, apply, glide])

  const fromClient = (x: number) => {
    const r = dialRef.current!.getBoundingClientRect()
    return Math.min(0.985, Math.max(0.015, (x - r.left) / r.width))
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return
    touched.current = true
    drag.current = { id: e.pointerId, x: e.clientX, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (!d.moved) {
      if (Math.abs(e.clientX - d.x) < 4) return
      d.moved = true
      cancelAnimationFrame(raf.current)
      rootRef.current?.setAttribute("data-dragging", "")
    }
    apply(fromClient(e.clientX))
  }
  // A drag settles on the nearest station; a click glides there
  const release = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    rootRef.current?.removeAttribute("data-dragging")
    if (!d.moved && cancelled) return
    const p = d.moved ? pos.current : fromClient(e.clientX)
    glide(at(nearestTo(p)), motion ? (d.moved ? 420 : 800) : 0, d.moved ? easeOut : easeInOut)
  }
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let n: number
    if (STEP[e.key]) n = target.current + STEP[e.key]
    else if (e.key === "Home") n = 0
    else if (e.key === "End") n = N - 1
    else return
    e.preventDefault()
    touched.current = true
    glide(at(Math.min(N - 1, Math.max(0, n))), motion ? 600 : 0)
  }

  const cur = signals[station]

  return (
    <section id="about" aria-labelledby="about-title" className="wrap pt-28 md:pt-40">
      <h2 id="about-title" className="section-title">
        Challenges I’ve tackled
      </h2>
      <p className="mt-6 max-w-xl text-lg text-muted">Six of them, from radar pulses to traffic lights. Drag the dial to tune in.</p>

      <div
        ref={rootRef}
        className="tuner mt-12 rounded-[1.75rem] border border-line bg-panel/70 p-4 sm:p-6 md:p-8"
        data-ready={ready || undefined}
        style={css({ "--p": at(0), "--s": 1 })}
        onPointerEnter={() => {
          held.current = true
        }}
        onPointerLeave={() => {
          held.current = false
          lastMove.current = performance.now()
        }}
      >
        <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-12 lg:gap-10">
          <div className="scope-screen lg:col-span-7">
            <div className="tn-visual">
              <SignalScope key={cur.id} kind={cur.id} />
            </div>
            <Snow level={level} motion={motion} />
            <span aria-hidden="true" className="tn-meter">
              {Array.from({ length: 6 }, (_, k) => (
                <i key={k} style={css({ "--k": k })} />
              ))}
            </span>
          </div>
          <div className="tn-text lg:col-span-5">
            {signals.map((s, i) => (
              <Station key={s.id} s={s} on={i === station} />
            ))}
          </div>
        </div>

        <div
          ref={dialRef}
          role="slider"
          tabIndex={0}
          aria-label="Tuning dial"
          aria-orientation="horizontal"
          aria-valuemin={1}
          aria-valuemax={N}
          aria-valuenow={station + 1}
          aria-valuetext={`${cur.label}: ${cur.title}`}
          className="tn-dial"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => release(e)}
          onPointerCancel={(e) => release(e, true)}
          onKeyDown={onKeyDown}
          onFocus={() => {
            held.current = true
          }}
          onBlur={() => {
            held.current = false
            lastMove.current = performance.now()
          }}
        >
          <span aria-hidden="true" className="tn-ticks">
            {Array.from({ length: TICKS }, (_, k) => (
              <i key={k} data-major={k % 5 === 0 || undefined} style={css({ "--x": k / (TICKS - 1) })} />
            ))}
          </span>
          {signals.map((s, i) => (
            <span key={s.id} aria-hidden="true" className="tn-station" data-on={i === station || undefined} style={css({ "--x": at(i) })}>
              <span className="tn-name-long">{s.label}</span>
              <span className="tn-name-short">{s.short}</span>
            </span>
          ))}
          <span aria-hidden="true" className="tn-needle" />
        </div>
      </div>
    </section>
  )
}

function Station({ s, on }: { s: Signal; on: boolean }) {
  return (
    <article className="tn-item" data-on={on || undefined}>
      <p className="flex min-h-[2.4rem] items-center gap-3 text-[0.95rem] text-muted">
        {s.rank ? (
          <>
            <span aria-hidden="true" className={`led text-[2.4rem] ${ledClass[s.rank]}`}>
              {s.rank}
            </span>
            <span className="sr-only">{ordinal[s.rank]} place, </span>
          </>
        ) : null}
        <span>{s.source}</span>
      </p>
      <h3 className="subhead mt-4">{s.title}</h3>
      <p className="mt-4 max-w-[46ch] text-muted">{s.body}</p>
      <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="led led-gold text-[2.6rem]">{s.figure.value}</span>
        <span className="text-sm text-muted">{s.figure.label}</span>
      </p>
      <a href={s.href} className="text-link mt-6 inline-flex items-center gap-1.5 text-[0.95rem]">
        {s.rank ? "See the result" : "See the project"}
        <ArrowDownRight className="size-4" aria-hidden="true" />
      </a>
    </article>
  )
}

/** Receiver static: white snow redrawn ~18 times a second while the needle is off a station */
function Snow({ level, motion }: { level: React.RefObject<number>; motion: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext("2d")
    if (!c || !ctx) return
    const w = 200
    const h = 112
    c.width = w
    c.height = h
    const img = ctx.createImageData(w, h)
    const d = img.data
    const draw = () => {
      // A brighter band rolls through, like a receiver between stations
      const band = Math.random() * h
      for (let y = 0; y < h; y++) {
        const lift = Math.abs(y - band) < 5 ? 1.7 : 1
        for (let x = 0; x < w; x++) {
          const o = (y * w + x) * 4
          const v = Math.random()
          d[o] = 222
          d[o + 1] = 229
          d[o + 2] = 255
          d[o + 3] = Math.min(255, v * v * 170 * lift)
        }
      }
      ctx.putImageData(img, 0, 0)
    }
    draw()
    if (!motion) return
    let raf = 0
    let last = 0
    let visible = false
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop)
      if (!visible || document.hidden || (level.current ?? 1) > 0.97 || t - last < 55) return
      last = t
      draw()
    }
    raf = requestAnimationFrame(loop)
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
    })
    io.observe(c)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
    }
  }, [motion, level])

  return <canvas ref={ref} aria-hidden="true" className="tn-snow" />
}

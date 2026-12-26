"use client"

import {
  RiBookOpenLine,
  RiDatabase2Line,
  RiGitForkLine,
  RiGlobalLine,
  RiGroupLine,
  RiLockLine,
  RiRobot2Line,
  RiRocketLine,
  RiShieldKeyholeLine,
  RiSpeedLine,
  RiStackLine,
} from "@remixicon/react"
import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"

const ICONS = [
  RiRobot2Line,
  RiRocketLine,
  RiLockLine,
  RiDatabase2Line,
  RiShieldKeyholeLine,
  RiSpeedLine,
  RiGroupLine,
  RiGlobalLine,
  RiBookOpenLine,
  RiStackLine,
  RiGitForkLine,
]

const CELL = 80
const RADIUS = 192
const MAX_SCALE = 2.2
const PULL = 0.4 // how far a nearby icon slides toward the cursor
const BASE_OPACITY = 0
const PEAK_OPACITY = 0.1

export const cellsNear = (x: number, y: number, { cols, rows }: { cols: number; rows: number }) => {
  const span = (offset: number, count: number) => {
    const first = Math.max(0, Math.ceil((offset - RADIUS) / CELL - 0.5))
    const last = Math.min(count - 1, Math.floor((offset + RADIUS) / CELL - 0.5))
    return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i)
  }
  return span(y, rows).flatMap((r) =>
    span(x, cols).flatMap((c) => {
      const dx = x - (c + 0.5) * CELL
      const dy = y - (r + 0.5) * CELL
      return Math.hypot(dx, dy) < RADIUS ? [{ dx, dy, index: r * cols + c }] : []
    }),
  )
}

const place = (el: HTMLElement, dx: number, dy: number) => {
  const t = Math.max(0, 1 - Math.hypot(dx, dy) / RADIUS)
  el.style.transform = `translate(${dx * t * PULL}px, ${dy * t * PULL}px) scale(${1 + (MAX_SCALE - 1) * t})`
  el.style.opacity = `${BASE_OPACITY + (PEAK_OPACITY - BASE_OPACITY) * t}`
}

// WHY: every icon is invisible until a pointer comes near, so a touch screen or reduced motion gets no grid at all.
const followsPointer = () =>
  window.matchMedia("(any-hover: hover) and (prefers-reduced-motion: no-preference)").matches

export const LandingBackground = () => {
  const [dims, setDims] = useState({ cols: 0, rows: 0 })
  const ref = useRef<HTMLDivElement>(null)
  const lit = useRef(new Set<HTMLElement>())

  // Fill the full page height (the layer is absolute inside main), re-measured as content grows.
  useEffect(() => {
    const parent = ref.current?.parentElement
    if (!parent || !followsPointer()) return
    const measure = () => {
      const cols = Math.ceil(window.innerWidth / CELL) + 1
      const rows = Math.ceil(parent.scrollHeight / CELL) + 1
      setDims((prev) => (prev.cols === cols && prev.rows === rows ? prev : { cols, rows }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(parent)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (!dims.cols) return
    let raf = 0
    const onMove = (e: MouseEvent) => {
      const mx = e.clientX
      const my = e.clientY
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const layer = ref.current
        if (!layer) return
        // The layer scrolls with the page, so offset icon positions by its live viewport rect.
        const rect = layer.getBoundingClientRect()
        const x = mx - rect.left
        const y = my - rect.top
        const next = new Set<HTMLElement>()
        for (const { index, dx, dy } of cellsNear(x, y, dims)) {
          const el = layer.children[index] as HTMLElement
          place(el, dx, dy)
          next.add(el)
        }
        for (const el of lit.current) if (!next.has(el)) place(el, RADIUS, 0)
        lit.current = next
      })
    }
    window.addEventListener("mousemove", onMove)
    return () => {
      window.removeEventListener("mousemove", onMove)
      cancelAnimationFrame(raf)
    }
  }, [dims])

  const cells: ReactNode[] = []
  for (let r = 0; r < dims.rows; r++) {
    for (let c = 0; c < dims.cols; c++) {
      const Icon = ICONS[(r * dims.cols + c) % ICONS.length]
      const x = c * CELL
      const y = r * CELL
      cells.push(
        <span
          key={`${r}-${c}`}
          className="absolute flex items-center justify-center text-foreground"
          style={{
            height: CELL,
            left: x,
            opacity: BASE_OPACITY,
            top: y,
            transition: "transform .75s ease-out, opacity .75s ease-out",
            width: CELL,
          }}
        >
          <Icon className="size-5" />
        </span>,
      )
    }
  }

  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ zIndex: -1 }}
    >
      {cells}
    </div>
  )
}

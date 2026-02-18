"use client"

import { useEffect, useRef, useCallback } from "react"
import "./grid-background.css"

const GRID_GAP = 28
const DOT_SIZE = 3
const DOT_RADIUS = 1
const INFLUENCE_RADIUS = 180

interface Dot {
  x: number
  y: number
  phase: number
  duration: number
  outer: boolean
}

export function GridBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const mouseRef = useRef({ x: -1000, y: -1000 })
  const rafRef = useRef<number>(0)
  const dotsRef = useRef<Dot[]>([])
  const timeRef = useRef(0)
  const lastTimeRef = useRef(0)
  const isDarkRef = useRef(true)

  const initDots = useCallback((width: number, height: number) => {
    const dots: Dot[] = []
    const cols = Math.ceil(width / GRID_GAP) + 1
    const rows = Math.ceil(height / GRID_GAP) + 1
    const offsetX = (width - (cols - 1) * GRID_GAP) / 2
    const offsetY = (height - (rows - 1) * GRID_GAP) / 2

    // Center of grid
    const cx = width / 2
    const cy = height / 2
    const maxDist = Math.sqrt(cx * cx + cy * cy)

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = offsetX + col * GRID_GAP
        const y = offsetY + row * GRID_GAP
        const distFromCenter = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2)
        const normalized = distFromCenter / maxDist

        dots.push({
          x,
          y,
          phase: Math.random() * Math.PI * 2,
          duration: 1 + Math.random() * 1,
          outer: normalized > 0.4,
        })
      }
    }
    dotsRef.current = dots
  }, [])

  const draw = useCallback((timestamp: number) => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const dt = lastTimeRef.current ? (timestamp - lastTimeRef.current) / 1000 : 0
    lastTimeRef.current = timestamp
    timeRef.current += dt

    const { width, height } = canvas
    const mouse = mouseRef.current
    const time = timeRef.current
    const isDark = isDarkRef.current

    ctx.clearRect(0, 0, width, height)

    const dots = dotsRef.current
    for (let i = 0; i < dots.length; i++) {
      const dot = dots[i]
      const dx = dot.x - mouse.x
      const dy = dot.y - mouse.y
      const dist = Math.sqrt(dx * dx + dy * dy)

      // Spinner-style independent pulse per dot
      const pulse = Math.sin(time / dot.duration + dot.phase) * 0.5 + 0.5 // 0→1
      let baseOpacity: number
      if (dot.outer) {
        // pulse-opacity-dim: 0 → 0.2
        baseOpacity = pulse * 0.2
      } else {
        // pulse-opacity: 0.4 → 1
        baseOpacity = 0.4 + pulse * 0.6
      }

      // Scale down for background subtlety
      baseOpacity *= 0.25

      // Mouse proximity boost
      let mouseInfluence = 0
      if (dist < INFLUENCE_RADIUS) {
        const t = 1 - dist / INFLUENCE_RADIUS
        mouseInfluence = t * t * (3 - 2 * t)
      }

      const opacity = baseOpacity + mouseInfluence * 0.5

      if (isDark) {
        ctx.fillStyle = `rgba(255, 255, 255, ${opacity})`
      } else {
        ctx.fillStyle = `rgba(0, 0, 0, ${opacity})`
      }
      ctx.beginPath()
      ctx.roundRect(
        dot.x - DOT_SIZE / 2,
        dot.y - DOT_SIZE / 2,
        DOT_SIZE,
        DOT_SIZE,
        DOT_RADIUS
      )
      ctx.fill()
    }

    rafRef.current = requestAnimationFrame(draw)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const darkQuery = window.matchMedia("(prefers-color-scheme: dark)")
    isDarkRef.current = darkQuery.matches
    const handleColorScheme = (e: MediaQueryListEvent) => {
      isDarkRef.current = e.matches
    }
    darkQuery.addEventListener("change", handleColorScheme)

    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      canvas.width = window.innerWidth * dpr
      canvas.height = window.innerHeight * dpr
      canvas.style.width = `${window.innerWidth}px`
      canvas.style.height = `${window.innerHeight}px`
      const ctx = canvas.getContext("2d")
      if (ctx) ctx.scale(dpr, dpr)
      initDots(window.innerWidth, window.innerHeight)
    }

    const handleMouseMove = (e: MouseEvent) => {
      mouseRef.current = { x: e.clientX, y: e.clientY }
    }

    const handleMouseLeave = () => {
      mouseRef.current = { x: -1000, y: -1000 }
    }

    resize()
    window.addEventListener("resize", resize)
    window.addEventListener("mousemove", handleMouseMove)
    document.addEventListener("mouseleave", handleMouseLeave)
    rafRef.current = requestAnimationFrame(draw)

    return () => {
      darkQuery.removeEventListener("change", handleColorScheme)
      window.removeEventListener("resize", resize)
      window.removeEventListener("mousemove", handleMouseMove)
      document.removeEventListener("mouseleave", handleMouseLeave)
      cancelAnimationFrame(rafRef.current)
    }
  }, [initDots, draw])

  return (
    <div className="grid-bg">
      <canvas ref={canvasRef} className="grid-bg-canvas" />
      <div className="grid-bg-label">
        <img
          src="/logo-full.png"
          alt="PlayKit"
          className="grid-bg-logo grid-bg-logo-dark"
          draggable={false}
        />
        <img
          src="/logo-full-white.png"
          alt="PlayKit"
          className="grid-bg-logo grid-bg-logo-light"
          draggable={false}
        />
      </div>
    </div>
  )
}

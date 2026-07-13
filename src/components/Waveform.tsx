import { useEffect, useRef } from "react"
import { computeWaveformPeaks } from "@/audio/waveform"

export function Waveform({ buffer }: { buffer: AudioBuffer }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const width = Math.max(1, Math.floor(container.clientWidth))
      const height = 36

      canvas.width = width * dpr
      canvas.height = height * dpr
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`

      const ctx = canvas.getContext("2d")
      if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const peaks = computeWaveformPeaks(buffer, width)
      let maxPeak = 0
      for (const p of peaks) if (p > maxPeak) maxPeak = p
      const norm = maxPeak > 0.001 ? 1 / maxPeak : 1

      const mid = height / 2
      const gradient = ctx.createLinearGradient(0, 0, 0, height)
      gradient.addColorStop(0, "#a5b4fc")
      gradient.addColorStop(0.5, "#818cf8")
      gradient.addColorStop(1, "#a5b4fc")
      ctx.fillStyle = gradient

      for (let x = 0; x < width; x++) {
        const h = Math.max(1.5, peaks[x] * norm * (height - 6))
        ctx.fillRect(x, mid - h / 2, 1, h)
      }
    }

    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(container)
    return () => ro.disconnect()
  }, [buffer])

  return (
    <div
      ref={containerRef}
      className="h-9 min-w-[140px] flex-1 overflow-hidden rounded-md bg-neutral-950 ring-1 ring-white/10"
    >
      <canvas ref={canvasRef} className="block" />
    </div>
  )
}

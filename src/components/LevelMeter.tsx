import { useEffect, useRef } from "react"

export function LevelMeter({ getLevel }: { getLevel: () => number }) {
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let raf = 0
    const tick = () => {
      const level = Math.min(1, getLevel())
      const el = barRef.current
      if (el) {
        el.style.width = `${level * 100}%`
        el.style.background =
          level > 0.85 ? "#ef4444" : level > 0.6 ? "#eab308" : "#22c55e"
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [getLevel])

  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div ref={barRef} className="h-full w-0 rounded-full transition-[width] duration-75" />
    </div>
  )
}

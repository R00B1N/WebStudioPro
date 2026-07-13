import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Play, Square, Circle, SkipBack, Timer } from "lucide-react"
import { engine } from "@/audio/engineInstance"
import { useTracks } from "@/hooks/useEngine"

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m.toString().padStart(2, "0")}:${s.toFixed(1).padStart(4, "0")}`
}

export function TransportBar() {
  useTracks()
  const [, setTick] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 100)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      if (e.code === "Space") {
        e.preventDefault()
        if (engine.isPlaying()) engine.stop()
        else void engine.play()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const playing = engine.isPlaying()
  const recording = engine.isRecording()

  return (
    <div className="mt-2 flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/40 p-1">
        <Button variant="ghost" size="icon" className="size-8" onClick={() => engine.rewind()}>
          <SkipBack className="size-4" />
        </Button>
        <Button
          variant={playing ? "default" : "ghost"}
          size="icon"
          className="size-8"
          onClick={() => engine.play()}
        >
          <Play className="size-4" />
        </Button>
        <Button variant="ghost" size="icon" className="size-8" onClick={() => engine.stop()}>
          <Square className="size-4" />
        </Button>
        <Button
          variant={recording ? "destructive" : "ghost"}
          size="icon"
          className={`size-8 ${recording ? "animate-pulse" : ""}`}
          onClick={() => (recording ? engine.stopRecording() : engine.startRecording())}
        >
          <Circle className="size-4" />
        </Button>
      </div>

      <span className="rounded-md bg-black/30 px-2 py-1 font-mono text-sm tabular-nums">
        {formatTime(engine.getPlayheadSeconds())}
      </span>

      <span className="text-xs font-medium text-muted-foreground">
        {recording ? (
          <span className="text-destructive">GRABANDO</span>
        ) : playing ? (
          "Reproduciendo"
        ) : (
          "Detenido"
        )}
      </span>

      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        BPM
        <input
          type="number"
          className="w-16 rounded-md border border-border bg-transparent px-1.5 py-0.5 text-sm tabular-nums outline-none focus-visible:border-ring"
          value={Math.round(engine.bpm)}
          min={20}
          max={300}
          onChange={(e) => {
            const value = Number(e.target.value)
            if (!Number.isFinite(value)) return
            engine.setBpm(value)
          }}
        />
      </label>

      <Button
        size="sm"
        variant={engine.metronomeEnabled ? "default" : "outline"}
        className="gap-1.5"
        onClick={() => engine.setMetronomeEnabled(!engine.metronomeEnabled)}
      >
        <Timer className="size-4" />
        Metrónomo
      </Button>

      <span className="ml-auto text-xs text-muted-foreground">
        MIDI:{" "}
        {engine.midiSupported
          ? engine.midiInputNames.length > 0
            ? engine.midiInputNames.join(", ")
            : "(ninguno detectado)"
          : "no soportado en este navegador"}
      </span>
    </div>
  )
}

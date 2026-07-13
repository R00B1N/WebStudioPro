import { useEffect, useRef, useState } from "react"
import { engine } from "@/audio/engineInstance"
import { Button } from "@/components/ui/button"

const WHITE_KEY_WIDTH = 32
const WHITE_KEY_HEIGHT = 110
const BLACK_KEY_WIDTH = 20
const BLACK_KEY_HEIGHT = 68

// Fraction of a white-key-width from the start of the octave, for each black note.
const BLACK_OFFSETS: Record<number, number> = { 1: 0.65, 3: 1.75, 6: 3.6, 8: 4.65, 10: 5.75 }

const START_MIDI = 36 // C2
const END_MIDI = 96 // C7 (5 octaves)

interface KeyInfo {
  midi: number
  isBlack: boolean
  x: number
}

function buildKeys(startMidi: number, endMidi: number): { keys: KeyInfo[]; width: number } {
  const keys: KeyInfo[] = []
  const whiteIndexAtMidi = new Map<number, number>()
  let whiteCount = 0

  for (let midi = startMidi; midi <= endMidi; midi++) {
    const n = ((midi % 12) + 12) % 12
    if (!(n in BLACK_OFFSETS)) {
      whiteIndexAtMidi.set(midi, whiteCount)
      keys.push({ midi, isBlack: false, x: whiteCount * WHITE_KEY_WIDTH })
      whiteCount++
    }
  }

  for (let midi = startMidi; midi <= endMidi; midi++) {
    const n = ((midi % 12) + 12) % 12
    if (n in BLACK_OFFSETS) {
      const octaveStart = midi - n
      const whiteStart = whiteIndexAtMidi.get(octaveStart) ?? 0
      keys.push({ midi, isBlack: true, x: (whiteStart + BLACK_OFFSETS[n]) * WHITE_KEY_WIDTH - BLACK_KEY_WIDTH / 2 })
    }
  }

  return { keys, width: whiteCount * WHITE_KEY_WIDTH }
}

const { keys: KEYS, width: KEYBOARD_WIDTH } = buildKeys(START_MIDI, END_MIDI)

export function Piano() {
  const [pressed, setPressed] = useState<Set<number>>(new Set())
  const [sustain, setSustain] = useState(false)
  const isMouseDown = useRef(false)
  const currentMidi = useRef<number | null>(null)

  useEffect(() => {
    const unsubscribe = engine.subscribeNotes((midi, on) => {
      setPressed((prev) => {
        const next = new Set(prev)
        if (on) next.add(midi)
        else next.delete(midi)
        return next
      })
    })
    const onWindowMouseUp = () => {
      if (isMouseDown.current && currentMidi.current != null) {
        engine.stopNote(currentMidi.current)
      }
      isMouseDown.current = false
      currentMidi.current = null
    }
    window.addEventListener("mouseup", onWindowMouseUp)
    return () => {
      unsubscribe()
      window.removeEventListener("mouseup", onWindowMouseUp)
    }
  }, [])

  const startNote = (midi: number) => {
    isMouseDown.current = true
    currentMidi.current = midi
    engine.playNote(midi, 100)
  }

  const enterNote = (midi: number) => {
    if (!isMouseDown.current) return
    if (currentMidi.current === midi) return
    if (currentMidi.current != null) engine.stopNote(currentMidi.current)
    currentMidi.current = midi
    engine.playNote(midi, 100)
  }

  return (
    <div className="flex items-center gap-3">
      <Button
        size="sm"
        variant={sustain ? "default" : "outline"}
        onClick={() => {
          const next = !sustain
          setSustain(next)
          engine.setSustain(next)
        }}
      >
        Sustain
      </Button>
      <div className="overflow-x-auto rounded-lg border border-border bg-card p-2">
        <div
          className="relative select-none"
          style={{ width: KEYBOARD_WIDTH, height: WHITE_KEY_HEIGHT }}
        >
        {KEYS.filter((k) => !k.isBlack).map((k) => (
          <div
            key={k.midi}
            onMouseDown={() => startNote(k.midi)}
            onMouseEnter={() => enterNote(k.midi)}
            className={`absolute top-0 rounded-b-sm border border-black/40 ${
              pressed.has(k.midi) ? "bg-primary" : "bg-white"
            }`}
            style={{ left: k.x, width: WHITE_KEY_WIDTH - 1, height: WHITE_KEY_HEIGHT }}
          />
        ))}
        {KEYS.filter((k) => k.isBlack).map((k) => (
          <div
            key={k.midi}
            onMouseDown={() => startNote(k.midi)}
            onMouseEnter={() => enterNote(k.midi)}
            className={`absolute top-0 z-10 rounded-b-sm ${
              pressed.has(k.midi) ? "bg-primary" : "bg-neutral-900"
            }`}
            style={{ left: k.x, width: BLACK_KEY_WIDTH, height: BLACK_KEY_HEIGHT }}
          />
        ))}
        </div>
      </div>
    </div>
  )
}

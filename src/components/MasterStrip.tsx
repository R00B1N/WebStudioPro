import { Slider } from "@/components/ui/slider"
import { LevelMeter } from "@/components/LevelMeter"
import { engine } from "@/audio/engineInstance"
import { Gauge } from "lucide-react"

export function MasterStrip() {
  return (
    <div className="flex w-44 flex-col gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-1.5">
      <div className="flex items-center gap-1.5 text-xs font-medium text-amber-500">
        <Gauge className="size-3.5" />
        Master
      </div>
      <Slider
        defaultValue={[engine.masterGain]}
        min={0}
        max={1.5}
        step={0.01}
        onValueChange={(v) => {
          engine.masterGain = Array.isArray(v) ? v[0] : v
        }}
      />
      <LevelMeter getLevel={() => engine.getMasterLevel()} />
    </div>
  )
}

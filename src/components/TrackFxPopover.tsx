import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Track } from "@/audio/Track"
import { SlidersHorizontal } from "lucide-react"

function FxSlider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (v: number) => string
  onChange: (v: number) => void
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <span className="tabular-nums">{format(value)}</span>
      </div>
      <Slider
        defaultValue={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={(v) => onChange(Array.isArray(v) ? v[0] : v)}
      />
    </div>
  )
}

export function TrackFxPopover({ track }: { track: Track }) {
  const [, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button size="icon" variant="outline" className="size-7" title="Efectos (EQ / Compresor / Delay)">
            <SlidersHorizontal className="size-3.5" />
          </Button>
        }
      />
      <PopoverContent className="w-72">
        <p className="text-xs font-medium text-muted-foreground">Ecualizador</p>
        <FxSlider
          label="Graves"
          value={track.eqLow}
          min={-20}
          max={20}
          step={0.5}
          format={(v) => `${v.toFixed(1)}dB`}
          onChange={(v) => {
            track.eqLow = v
            refresh()
          }}
        />
        <FxSlider
          label="Medios"
          value={track.eqMid}
          min={-20}
          max={20}
          step={0.5}
          format={(v) => `${v.toFixed(1)}dB`}
          onChange={(v) => {
            track.eqMid = v
            refresh()
          }}
        />
        <FxSlider
          label="Agudos"
          value={track.eqHigh}
          min={-20}
          max={20}
          step={0.5}
          format={(v) => `${v.toFixed(1)}dB`}
          onChange={(v) => {
            track.eqHigh = v
            refresh()
          }}
        />

        <p className="mt-1 text-xs font-medium text-muted-foreground">Compresor</p>
        <FxSlider
          label="Umbral"
          value={track.compThreshold}
          min={-60}
          max={0}
          step={1}
          format={(v) => `${v.toFixed(0)}dB`}
          onChange={(v) => {
            track.compThreshold = v
            refresh()
          }}
        />
        <FxSlider
          label="Ratio"
          value={track.compRatio}
          min={1}
          max={20}
          step={0.5}
          format={(v) => `${v.toFixed(1)}:1`}
          onChange={(v) => {
            track.compRatio = v
            refresh()
          }}
        />

        <p className="mt-1 text-xs font-medium text-muted-foreground">Delay</p>
        <FxSlider
          label="Tiempo"
          value={track.delayTime}
          min={0.01}
          max={1}
          step={0.01}
          format={(v) => `${Math.round(v * 1000)}ms`}
          onChange={(v) => {
            track.delayTime = v
            refresh()
          }}
        />
        <FxSlider
          label="Feedback"
          value={track.delayFeedback}
          min={0}
          max={0.9}
          step={0.01}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => {
            track.delayFeedback = v
            refresh()
          }}
        />
        <FxSlider
          label="Mezcla"
          value={track.delayWet}
          min={0}
          max={1}
          step={0.01}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => {
            track.delayWet = v
            refresh()
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

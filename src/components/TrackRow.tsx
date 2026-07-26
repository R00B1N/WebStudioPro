import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import { LevelMeter } from "@/components/LevelMeter"
import { Waveform } from "@/components/Waveform"
import { TrackFxPopover } from "@/components/TrackFxPopover"
import { Track } from "@/audio/Track"
import { AudioTrack } from "@/audio/AudioTrack"
import { InstrumentTrack } from "@/audio/InstrumentTrack"
import { engine } from "@/audio/engineInstance"
import {
  AudioWaveform,
  Piano,
  Circle,
  Trash2,
  ArrowUp,
  ArrowDown,
  Pencil,
  Keyboard,
  KeyboardOff,
  Snowflake,
  Copy,
  Loader2,
} from "lucide-react"

function IconButton({
  label,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button size="icon" {...props}>
            {children}
          </Button>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function TrackRow({
  track,
  isFirst,
  isLast,
}: {
  track: Track
  isFirst: boolean
  isLast: boolean
}) {
  const [, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(track.name)

  const isInstrument = track instanceof InstrumentTrack
  const accent = isInstrument ? "border-l-violet-500" : "border-l-sky-500"

  useEffect(() => {
    if (track instanceof InstrumentTrack && !track.isReady) {
      track.ready.then(refresh)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track])

  const commitName = () => {
    const trimmed = nameDraft.trim()
    if (trimmed) engine.renameTrack(track.id, trimmed)
    setEditingName(false)
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger
        className={`flex flex-wrap items-center gap-4 rounded-lg border border-border border-l-4 ${accent} bg-card p-3 shadow-sm`}
      >
      <div className="flex w-40 shrink-0 items-center gap-2">
        <div
          className={`flex size-8 shrink-0 items-center justify-center rounded-md ${
            isInstrument ? "bg-violet-500/15 text-violet-400" : "bg-sky-500/15 text-sky-400"
          }`}
        >
          {isInstrument ? <Piano className="size-4" /> : <AudioWaveform className="size-4" />}
        </div>
        <div className="min-w-0 flex-1">
          {editingName ? (
            <input
              autoFocus
              className="w-full rounded border border-border bg-transparent px-1 text-sm outline-none"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitName()
                if (e.key === "Escape") {
                  setNameDraft(track.name)
                  setEditingName(false)
                }
              }}
            />
          ) : (
            <button
              className="group flex items-center gap-1 truncate text-left text-sm font-medium"
              onClick={() => {
                setNameDraft(track.name)
                setEditingName(true)
              }}
            >
              <span className="truncate">{track.name}</span>
              <Pencil className="size-3 shrink-0 opacity-0 group-hover:opacity-60" />
            </button>
          )}
          <Badge variant="secondary" className="px-1.5 py-0 text-[10px] font-normal">
            {track.getTypeName()}
          </Badge>
        </div>
      </div>

      <div className="flex w-36 flex-col gap-1.5">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Volumen</span>
        </div>
        <Slider
          defaultValue={[track.gain]}
          min={0}
          max={1.5}
          step={0.01}
          onValueChange={(v) => {
            track.gain = Array.isArray(v) ? v[0] : v
          }}
        />
        <LevelMeter getLevel={() => track.getLevel()} />
      </div>

      <div className="flex w-28 flex-col gap-1.5">
        <span className="text-xs text-muted-foreground">Pan</span>
        <Slider
          defaultValue={[track.pan]}
          min={-1}
          max={1}
          step={0.01}
          onValueChange={(v) => {
            track.pan = Array.isArray(v) ? v[0] : v
          }}
        />
      </div>

      <div className="flex gap-1">
        <Button
          size="sm"
          variant={track.muted ? "destructive" : "outline"}
          onClick={() => {
            track.muted = !track.muted
            engine.updateAudibility()
            refresh()
          }}
        >
          M
        </Button>
        <Button
          size="sm"
          variant={track.soloed ? "default" : "outline"}
          onClick={() => {
            track.soloed = !track.soloed
            engine.updateAudibility()
            refresh()
          }}
        >
          S
        </Button>
        <TrackFxPopover track={track} />
      </div>

      {track instanceof AudioTrack && (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={track.armed ? "destructive" : "outline"}
            className="gap-1"
            onClick={() => {
              track.armed = !track.armed
              refresh()
            }}
          >
            {track.armed && <Circle className="size-2 animate-pulse fill-current" />}
            {track.armed ? "Armado" : "Arm"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
            Cargar audio...
          </Button>
          {track.buffer ? (
            <Waveform buffer={track.buffer} />
          ) : (
            <span className="text-xs text-muted-foreground">(sin audio)</span>
          )}
          {track.buffer && (
            <a
              className="text-xs whitespace-nowrap text-muted-foreground underline hover:text-foreground"
              href={URL.createObjectURL(track.getWavBlob()!)}
              download={`${track.name}.wav`}
            >
              Descargar WAV
            </a>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (file) {
                await track.loadFile(file)
                engine.saveSessionMeta()
                refresh()
              }
            }}
          />
        </div>
      )}

      {track instanceof InstrumentTrack && (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
            Cargar SoundFont...
          </Button>
          {track.soundFontName ? (
            <>
              <span className="max-w-32 truncate text-xs text-muted-foreground" title={track.soundFontName}>
                {track.soundFontName}
              </span>
              {track.presets.length > 0 && (
                <Select
                  value={track.currentPresetIndex != null ? String(track.currentPresetIndex) : undefined}
                  onValueChange={(v) => {
                    track.selectPreset(Number(v))
                    refresh()
                  }}
                >
                  <SelectTrigger size="sm" className="w-full sm:w-52">
                    <SelectValue placeholder="Preset...">
                      {(value: string | null) => {
                        const preset = value != null ? track.presets[Number(value)] : undefined
                        return preset ? `${preset.bank}:${preset.num} ${preset.name}` : "Preset..."
                      }}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {track.presets.map((p, i) => (
                      <SelectItem key={`${p.bank}-${p.num}`} value={String(i)}>
                        {p.bank}:{p.num} {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <div className="flex flex-wrap items-center gap-3 border-l border-border pl-3">
                <div className="flex w-20 flex-col gap-1">
                  <span className="text-[10px] text-muted-foreground">Reverb</span>
                  <Slider
                    defaultValue={[track.reverbLevel]}
                    min={0}
                    max={1}
                    step={0.01}
                    onValueChange={(v) => track.setReverbLevel(Array.isArray(v) ? v[0] : v)}
                  />
                </div>
                <div className="flex w-20 flex-col gap-1">
                  <span className="text-[10px] text-muted-foreground">Attack</span>
                  <Slider
                    defaultValue={[track.attackSeconds]}
                    min={0.001}
                    max={2}
                    step={0.001}
                    onValueChange={(v) =>
                      track.setEnvelope(Array.isArray(v) ? v[0] : v, track.releaseSeconds)
                    }
                  />
                </div>
                <div className="flex w-20 flex-col gap-1">
                  <span className="text-[10px] text-muted-foreground">Release</span>
                  <Slider
                    defaultValue={[track.releaseSeconds]}
                    min={0.001}
                    max={3}
                    step={0.001}
                    onValueChange={(v) =>
                      track.setEnvelope(track.attackSeconds, Array.isArray(v) ? v[0] : v)
                    }
                  />
                </div>
              </div>
              <div className="flex w-28 flex-col gap-1 border-l border-border pl-3">
                <span className="text-[10px] text-muted-foreground">Canal MIDI</span>
                <Select
                  value={track.midiChannel == null ? "omni" : String(track.midiChannel)}
                  onValueChange={(v) => {
                    track.setMidiChannel(v === "omni" ? null : Number(v))
                    refresh()
                  }}
                >
                  <SelectTrigger size="sm" className="w-full">
                    <SelectValue>
                      {track.midiChannel == null ? "Omni" : `Canal ${track.midiChannel + 1}`}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="omni">Omni (todos)</SelectItem>
                    {Array.from({ length: 16 }, (_, i) => (
                      <SelectItem key={i} value={String(i)}>
                        Canal {i + 1}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-1 border-l border-border pl-3">
                <IconButton
                  label={track.midiEnabled ? "Recibe teclado/MIDI" : "No recibe teclado/MIDI"}
                  variant={track.midiEnabled ? "outline" : "ghost"}
                  className="size-7"
                  onClick={() => {
                    track.midiEnabled = !track.midiEnabled
                    refresh()
                  }}
                >
                  {track.midiEnabled ? <Keyboard className="size-3.5" /> : <KeyboardOff className="size-3.5" />}
                </IconButton>
                <IconButton
                  label={track.frozen ? "Descongelar pad" : "Congelar el acorde actual (pad)"}
                  variant={track.frozen ? "default" : "outline"}
                  className={`size-7 ${track.frozen ? "text-sky-100" : ""}`}
                  onClick={() => {
                    if (track.frozen) engine.unfreezeTrack(track.id)
                    else engine.freezeTrack(track.id)
                    refresh()
                  }}
                >
                  <Snowflake className="size-3.5" />
                </IconButton>
              </div>
            </>
          ) : (
            <span className="text-xs text-muted-foreground">(sin SoundFont)</span>
          )}
          {!track.isReady && (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              Cargando motor de audio...
            </span>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".sf2,.sf3"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (file) {
                await track.loadSoundFont(file)
                engine.saveSessionMeta()
                refresh()
              }
            }}
          />
        </div>
      )}

      <div className="ml-auto flex items-center gap-1">
        <IconButton
          label="Mover arriba"
          variant="ghost"
          className="size-7"
          disabled={isFirst}
          onClick={() => engine.moveTrack(track.id, "up")}
        >
          <ArrowUp className="size-3.5" />
        </IconButton>
        <IconButton
          label="Mover abajo"
          variant="ghost"
          className="size-7"
          disabled={isLast}
          onClick={() => engine.moveTrack(track.id, "down")}
        >
          <ArrowDown className="size-3.5" />
        </IconButton>
        <IconButton
          label="Duplicar pista"
          variant="ghost"
          className="size-7"
          onClick={() => void engine.duplicateTrack(track.id)}
        >
          <Copy className="size-3.5" />
        </IconButton>
        <IconButton
          label="Eliminar pista"
          variant="ghost"
          className="size-7 text-destructive hover:text-destructive"
          onClick={() => engine.removeTrack(track.id)}
        >
          <Trash2 className="size-3.5" />
        </IconButton>
      </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem
          onClick={() => {
            setNameDraft(track.name)
            setEditingName(true)
          }}
        >
          <Pencil className="size-3.5" />
          Renombrar
        </ContextMenuItem>
        <ContextMenuItem onClick={() => void engine.duplicateTrack(track.id)}>
          <Copy className="size-3.5" />
          Duplicar
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onClick={() => engine.removeTrack(track.id)}>
          <Trash2 className="size-3.5" />
          Eliminar
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

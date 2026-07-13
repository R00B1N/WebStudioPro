import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { TrackRow } from "@/components/TrackRow"
import { engine } from "@/audio/engineInstance"
import { useTracks } from "@/hooks/useEngine"
import {
  AudioWaveform,
  Piano,
  Music,
  Download,
  Loader2,
  FilePlus2,
  FileUp,
  FileDown,
} from "lucide-react"

export function TrackArea() {
  const tracks = useTracks()
  const [exporting, setExporting] = useState(false)
  const [exportingSession, setExportingSession] = useState(false)
  const importInputRef = useRef<HTMLInputElement>(null)

  const exportMixdown = async () => {
    setExporting(true)
    try {
      const blob = await engine.renderMixdown()
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "mezcla.wav"
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setExporting(false)
    }
  }

  const exportSession = async () => {
    setExportingSession(true)
    try {
      const blob = await engine.exportSessionFile()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "proyecto-webstudiopro.json"
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setExportingSession(false)
    }
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="gap-1.5" onClick={() => engine.addAudioTrack()}>
          <AudioWaveform className="size-4" /> Pista de audio
        </Button>
        <Button variant="outline" className="gap-1.5" onClick={() => engine.addInstrumentTrack()}>
          <Piano className="size-4" /> Pista de instrumento
        </Button>
        <Button variant="outline" className="ml-auto gap-1.5" disabled={exporting} onClick={exportMixdown}>
          {exporting ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
          Exportar mezcla
        </Button>
        <Button
          variant="outline"
          className="gap-1.5"
          disabled={exportingSession}
          onClick={exportSession}
        >
          {exportingSession ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
          Exportar sesión
        </Button>
        <Button variant="outline" className="gap-1.5" onClick={() => importInputRef.current?.click()}>
          <FileUp className="size-4" />
          Importar sesión
        </Button>
        <input
          ref={importInputRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            if (confirm("¿Importar esta sesión? Se reemplaza el proyecto actual.")) {
              await engine.importSessionFile(file)
            }
            e.target.value = ""
          }}
        />
        <Button
          variant="outline"
          className="gap-1.5"
          onClick={() => {
            if (tracks.length === 0 || confirm("¿Empezar un proyecto nuevo? Se perderá la sesión actual.")) {
              void engine.newSession()
            }
          }}
        >
          <FilePlus2 className="size-4" />
          Nuevo proyecto
        </Button>
      </div>

      {tracks.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border text-muted-foreground">
          <Music className="size-8 opacity-40" />
          <p className="text-sm">Aún no hay pistas</p>
          <p className="text-xs opacity-70">Agrega una pista de audio o de instrumento para empezar</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {tracks.map((track, i) => (
            <TrackRow key={track.id} track={track} isFirst={i === 0} isLast={i === tracks.length - 1} />
          ))}
        </div>
      )}
    </div>
  )
}

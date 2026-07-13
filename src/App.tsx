import { TransportBar } from "@/components/TransportBar"
import { TrackArea } from "@/components/TrackArea"
import { Piano } from "@/components/Piano"
import { MasterStrip } from "@/components/MasterStrip"
import { ThemeToggle } from "@/components/ThemeToggle"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AudioLines } from "lucide-react"

function App() {
  return (
    <TooltipProvider>
      <div className="flex h-screen flex-col bg-background text-foreground">
        <header className="border-b border-border bg-gradient-to-b from-muted/30 to-transparent px-4 py-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <div className="flex size-7 items-center justify-center rounded-md bg-primary/15 text-primary">
                  <AudioLines className="size-4" />
                </div>
                <h1 className="text-sm font-semibold tracking-wide">WebStudioPro</h1>
              </div>
              <TransportBar />
            </div>
            <MasterStrip />
            <ThemeToggle />
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4">
          <TrackArea />
        </main>
        <footer className="border-t border-border p-3">
          <Piano />
        </footer>
      </div>
    </TooltipProvider>
  )
}

export default App

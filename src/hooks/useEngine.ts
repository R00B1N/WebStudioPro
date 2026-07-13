import { useSyncExternalStore } from "react"
import { engine } from "@/audio/engineInstance"

export function useTracks() {
  return useSyncExternalStore(engine.subscribe, engine.getTracks)
}

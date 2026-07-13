import { useSyncExternalStore } from "react"

type Theme = "light" | "dark"

const STORAGE_KEY = "webstudiopro:theme"
const listeners = new Set<() => void>()

function getTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light"
}

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark")
  localStorage.setItem(STORAGE_KEY, theme)
  listeners.forEach((l) => l())
}

const stored = localStorage.getItem(STORAGE_KEY) as Theme | null
const initial: Theme =
  stored ?? (document.documentElement.classList.contains("dark") ? "dark" : "light")
applyTheme(initial)

export function toggleTheme() {
  applyTheme(getTheme() === "dark" ? "light" : "dark")
}

export function useTheme() {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
    getTheme
  )
}

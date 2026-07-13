import { Button } from "@/components/ui/button"
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"
import { useTheme, toggleTheme } from "@/hooks/useTheme"
import { Sun, Moon } from "lucide-react"

export function ThemeToggle() {
  const theme = useTheme()

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button variant="outline" size="icon" onClick={toggleTheme}>
            {theme === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />}
          </Button>
        }
      />
      <TooltipContent>{theme === "dark" ? "Modo oscuro" : "Modo claro"}</TooltipContent>
    </Tooltip>
  )
}

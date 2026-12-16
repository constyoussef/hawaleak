"use client"

import { useSyncExternalStore } from "react"
import { Moon, Sun } from "lucide-react"
import { useTranslations } from "next-intl"
import { THEME_KEY } from "@/lib/theme"

/** Day / Night switch. Day is the default; the choice is kept in this browser. */
const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
  return () => observer.disconnect()
}
const isNight = () => document.documentElement.classList.contains("dark")

export function ThemeToggle() {
  const t = useTranslations("nav")
  // The server renders Day; the head script may have set Night before paint.
  const night = useSyncExternalStore(subscribe, isNight, () => false)

  const toggle = () => {
    const next = !night
    document.documentElement.classList.toggle("dark", next)
    window.localStorage.setItem(THEME_KEY, next ? "night" : "day")
  }

  const label = night ? t("themeDay") : t("themeNight")
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="inline-flex size-9 items-center justify-center rounded-pill border border-separator text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
    >
      {night ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
    </button>
  )
}

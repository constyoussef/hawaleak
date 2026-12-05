import type { Config } from "tailwindcss"
import tokensPreset from "@hawaleak/tokens/dist/tailwind-preset.js"
import sharedConfig from "../../../packages/ui/tailwind.config"

// The shadcn-style names stay (packages/ui components use them) but read the
// rgb-triplet variables that globals.css maps to the Quiet Heritage tokens.
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`

// Tailwind 3's `presets` typing rejects a full Config; the preset only needs the theme.
const sharedPreset: Partial<Config> = { ...sharedConfig, presets: undefined }

const config: Config = {
  presets: [sharedPreset, tokensPreset],
  content: [
    "./src/**/*.{ts,tsx}",
    "../../../packages/ui/src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-plex)", "IBM Plex Sans Arabic", "sans-serif"],
      },
      colors: {
        border: v("border"),
        input: v("input"),
        ring: v("ring"),
        background: v("background"),
        foreground: v("foreground"),
        primary: { DEFAULT: v("primary"), foreground: v("primary-foreground") },
        secondary: { DEFAULT: v("secondary"), foreground: v("secondary-foreground") },
        destructive: { DEFAULT: v("destructive"), foreground: v("destructive-foreground") },
        muted: { DEFAULT: v("muted"), foreground: v("muted-foreground") },
        accent: { DEFAULT: v("accent"), foreground: v("accent-foreground") },
        popover: { DEFAULT: v("popover"), foreground: v("popover-foreground") },
        card: { DEFAULT: v("card"), foreground: v("card-foreground") },
      },
    },
  },
}

export default config

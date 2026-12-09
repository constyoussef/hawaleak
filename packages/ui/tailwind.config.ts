import type { Config } from "tailwindcss"
import tokensPreset from "@hawaleak/tokens/dist/tailwind-preset.js"

// Shared web preset: the @hawaleak/tokens colours and radii, the Plex font,
// elevation, and the shadcn-style aliases older admin screens still use
// (mapped to the same tokens in src/globals.css; retire them in MD.5).
const alias = (name: string) => `rgb(var(--${name}) / <alpha-value>)`

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  presets: [tokensPreset],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-plex)", "IBM Plex Sans Arabic", "system-ui", "sans-serif"],
      },
      boxShadow: {
        raised: "0 1px 2px rgb(28 25 23 / 0.06), 0 8px 24px rgb(28 25 23 / 0.08)",
        overlay: "0 2px 6px rgb(28 25 23 / 0.08), 0 24px 64px rgb(28 25 23 / 0.16)",
      },
      colors: {
        border: alias("border"),
        input: alias("input"),
        ring: alias("ring"),
        background: alias("background"),
        foreground: alias("foreground"),
        primary: { DEFAULT: alias("primary"), foreground: alias("primary-foreground") },
        secondary: { DEFAULT: alias("secondary"), foreground: alias("secondary-foreground") },
        destructive: { DEFAULT: alias("destructive"), foreground: alias("destructive-foreground") },
        muted: { DEFAULT: alias("muted"), foreground: alias("muted-foreground") },
        accent: { DEFAULT: alias("accent"), foreground: alias("accent-foreground") },
        popover: { DEFAULT: alias("popover"), foreground: alias("popover-foreground") },
        card: { DEFAULT: alias("card"), foreground: alias("card-foreground") },
      },
      keyframes: {
        "hk-fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "hk-pop-in": { from: { opacity: "0", transform: "translateY(4px) scale(0.98)" }, to: { opacity: "1", transform: "none" } },
        "hk-slide-in-start": { from: { transform: "translateX(var(--hk-drawer-from, -100%))" }, to: { transform: "none" } },
      },
      animation: {
        "hk-fade-in": "hk-fade-in 150ms ease-out",
        "hk-pop-in": "hk-pop-in 180ms cubic-bezier(0.2, 0.7, 0.2, 1)",
        "hk-slide-in-start": "hk-slide-in-start 220ms cubic-bezier(0.2, 0.7, 0.2, 1)",
      },
    },
  },
}

export default config

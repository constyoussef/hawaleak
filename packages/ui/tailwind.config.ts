import type { Config } from "tailwindcss"
import tokensPreset from "@hawaleak/tokens/dist/tailwind-preset.js"

// Shared web preset: the @hawaleak/tokens colours and radii, the Plex font,
// elevation and motion. Use token class names (bg-surface, text-ink-2,
// border-separator, bg-brand…); there are no shadcn-style aliases.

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

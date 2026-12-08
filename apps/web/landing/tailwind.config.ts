import type { Config } from "tailwindcss"
import tokensPreset from "@hawaleak/tokens/dist/tailwind-preset.js"

// The landing site styles straight from @hawaleak/tokens (colours, radii);
// light/dark follows the device via tokens.css.
const config: Config = {
  presets: [tokensPreset],
  content: ["./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-plex)", "IBM Plex Sans Arabic", "system-ui", "sans-serif"],
      },
      maxWidth: { reading: "720px", grid: "1120px" },
      boxShadow: {
        raised: "0 1px 2px rgb(28 25 23 / 0.06), 0 8px 24px rgb(28 25 23 / 0.08)",
        overlay: "0 2px 6px rgb(28 25 23 / 0.08), 0 24px 64px rgb(28 25 23 / 0.16)",
      },
    },
  },
}

export default config

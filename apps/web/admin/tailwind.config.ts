import type { Config } from "tailwindcss"
import uiPreset from "../../../packages/ui/tailwind.config"

// Tokens, font, elevation and motion all come from the
// @hawaleak/ui preset (which wraps the @hawaleak/tokens preset).
const config: Config = {
  presets: [{ ...uiPreset, content: [] }],
  content: ["./src/**/*.{ts,tsx}", "../../../packages/ui/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Purple-tinted shadows (the shared preset's are warm grey).
      boxShadow: {
        raised: "0 1px 2px rgb(24 19 34 / 0.06), 0 8px 24px rgb(24 19 34 / 0.08)",
        overlay: "0 2px 6px rgb(24 19 34 / 0.08), 0 24px 64px rgb(13 8 22 / 0.2)",
      },
    },
  },
}

export default config

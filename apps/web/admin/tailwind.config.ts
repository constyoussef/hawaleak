import type { Config } from "tailwindcss"
import uiPreset from "../../../packages/ui/tailwind.config"

// Tokens, font, elevation and motion all come from the
// @hawaleak/ui preset (which wraps the @hawaleak/tokens preset).
const config: Config = {
  presets: [{ ...uiPreset, content: [] }],
  content: ["./src/**/*.{ts,tsx}", "../../../packages/ui/src/**/*.{ts,tsx}"],
}

export default config

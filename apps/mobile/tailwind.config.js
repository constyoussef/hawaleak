/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
    "../../packages/ui/src/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: "#B4232A",
        "primary-dark": "#920216",
        "primary-light": "#FFB3AE",
        "surface-dark": "#0D0E15",
        "surface-card": "rgba(26, 28, 46, 0.6)",
      },
    },
  },
  plugins: [],
}

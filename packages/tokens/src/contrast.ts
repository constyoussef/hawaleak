const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const luminance = (hex: string): number => {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2.x contrast ratio between two opaque #RRGGBB colours. */
export function contrastRatio(aHex: string, bHex: string): number {
  const [hi, lo] = [luminance(aHex), luminance(bHex)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

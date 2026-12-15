import { buildingTitle, landmarkLine, streetLine, type NamedBuilding } from "@/lib/buildings/display"

/** A line under a building's name: "street number · landmark". */
export function addressLine(b: NamedBuilding, locale: string): string {
  return [streetLine(b, locale), landmarkLine(b, locale)].filter(Boolean).join(" · ")
}

export { buildingTitle }

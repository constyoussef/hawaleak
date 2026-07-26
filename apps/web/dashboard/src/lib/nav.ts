import { PlaceType } from "@hawaleak/types"

const commonNav = ["overview", "crowd-status", "analytics", "settings"]

const typeNav: Record<PlaceType, string[]> = {
  RESTAURANT: ["menu", "orders"],
  CAFE: ["menu"],
  BARBERSHOP: ["appointments", "staff"],
  PHARMACY: ["products", "prescriptions"],
  CLINIC: ["appointments", "doctors"],
  GYM: ["memberships", "classes"],
}

export function getNavItems(type: PlaceType) {
  return [...commonNav, ...(typeNav[type] ?? [])]
}

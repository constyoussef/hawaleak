import "server-only"
import type { PlanChecklist } from "@hawaleak/types"
import { apiFetch } from "./api"

/** The editable plan checklist with live metric values (ADMIN; permission usage.view). */
export function getPlanChecklist() {
  return apiFetch<PlanChecklist>("/platform/plan")
}

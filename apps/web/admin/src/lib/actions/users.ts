"use server"

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from "next/cache"
import { ApiError, apiFetch } from "@/lib/api"
import type { StaffRole } from "@/lib/auth/roles"

export type CreateStaffState = { ok?: boolean; error?: "exists" | "invalid" | "unknown" }

export async function createStaff(
  _: CreateStaffState,
  formData: FormData,
): Promise<CreateStaffState> {
  try {
    await apiFetch("/users/staff", {
      method: "POST",
      body: JSON.stringify({
        email: formData.get("email"),
        password: formData.get("password"),
        role: formData.get("role") as StaffRole,
      }),
    })
  } catch (err) {
    unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
    if (err instanceof ApiError && err.status === 409) return { error: "exists" }
    if (err instanceof ApiError && err.status === 400) return { error: "invalid" }
    return { error: "unknown" }
  }
  revalidatePath("/[locale]/users", "page")
  return { ok: true }
}

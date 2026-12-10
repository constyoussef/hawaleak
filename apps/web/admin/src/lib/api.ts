import "server-only"
import { redirect } from "next/navigation"
import { CLIENT_SUPPORTS_HEADER, SUPPORTS_CATEGORIES } from "@hawaleak/types"
import { getAccessToken } from "./auth/session"

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

/** Server-only fetch to the Hawaleak API with the staff bearer token. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken()
  const res = await fetch(`${process.env.API_URL}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      // The admin shows places from every category, including ones added as
      // data (no legacy `type`); the API leaves those out without this.
      [CLIENT_SUPPORTS_HEADER]: SUPPORTS_CATEGORIES,
      ...(token && { Authorization: `Bearer ${token}` }),
      ...init.headers,
    },
  })
  // The session behind this token is over (revoked, disabled, demoted).
  if (res.status === 401 && token) redirect("/api/session-ended")
  if (!res.ok) throw new ApiError(res.status, await res.text())
  return res.json() as Promise<T>
}

/** The API's validation reason from an error body (Nest: `message` string or list). */
export function apiReason(err: ApiError): string | null {
  try {
    const parsed = JSON.parse(err.message) as { message?: string | string[] }
    return Array.isArray(parsed.message) ? parsed.message.join("; ") : (parsed.message ?? null)
  } catch {
    return null
  }
}

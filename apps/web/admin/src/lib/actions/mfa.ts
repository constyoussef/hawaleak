"use server"

import { revalidatePath } from "next/cache"
import { unstable_rethrow } from "next/navigation"
import type { MfaBackupCodes, MfaSetup, MfaStatus } from "@hawaleak/types"
import { ApiError, apiFetch } from "@/lib/api"
import { setupView, type MfaSetupView } from "@/lib/auth/mfa"

export type MfaSettingsError = "codeInvalid" | "codeLocked" | "required" | "unavailable" | "unknown"

export type MfaSettingsState = {
  setup?: MfaSetupView
  backupCodes?: string[]
  done?: "enabled" | "disabled" | "codes"
  error?: MfaSettingsError
}

function failed(err: unknown, prev: MfaSettingsState): MfaSettingsState {
  unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
  const status = err instanceof ApiError ? err.status : 0
  const error: MfaSettingsError =
    status === 400
      ? "codeInvalid"
      : status === 429
        ? "codeLocked"
        : status === 403
          ? "required"
          : status === 503
            ? "unavailable"
            : "unknown"
  return { ...prev, error, done: undefined }
}

const settingsPath = "/[locale]/settings"
const post = <T,>(path: string, body?: object) =>
  apiFetch<{ data: T }>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined })

/** Step 1: a new secret to scan. */
async function startMfaSetup(prev: MfaSettingsState): Promise<MfaSettingsState> {
  try {
    const { data } = await post<MfaSetup>("/auth/mfa/setup")
    return { setup: await setupView(data) }
  } catch (err) {
    return failed(err, prev)
  }
}

/** Step 2: the first code turns it on; the backup codes are shown once. */
async function enableMfa(prev: MfaSettingsState, formData: FormData): Promise<MfaSettingsState> {
  try {
    const { data } = await post<MfaBackupCodes>("/auth/mfa/enable", { code: formData.get("code") })
    revalidatePath(settingsPath, "page")
    return { backupCodes: data.backupCodes, done: "enabled" }
  } catch (err) {
    return failed(err, prev)
  }
}

async function regenerateBackupCodes(prev: MfaSettingsState, formData: FormData): Promise<MfaSettingsState> {
  try {
    const { data } = await post<MfaBackupCodes>("/auth/mfa/backup-codes", { code: formData.get("code") })
    revalidatePath(settingsPath, "page")
    return { backupCodes: data.backupCodes, done: "codes" }
  } catch (err) {
    return failed(err, prev)
  }
}

async function disableMfa(prev: MfaSettingsState, formData: FormData): Promise<MfaSettingsState> {
  try {
    await post<MfaStatus>("/auth/mfa/disable", { code: formData.get("code") })
  } catch (err) {
    return failed(err, prev)
  }
  revalidatePath(settingsPath, "page")
  return { done: "disabled" }
}

export type MfaOp = "setup" | "enable" | "codes" | "disable"

/** One action for the settings card; the submit button's `op` picks the step. */
export async function mfaSettings(prev: MfaSettingsState, formData: FormData): Promise<MfaSettingsState> {
  switch (formData.get("op") as MfaOp) {
    case "setup":
      return startMfaSetup(prev)
    case "enable":
      return enableMfa(prev, formData)
    case "codes":
      return regenerateBackupCodes(prev, formData)
    case "disable":
      return disableMfa(prev, formData)
    default:
      return { ...prev, error: "unknown" }
  }
}

import 'server-only'
import QRCode from 'qrcode'
import type { MfaBackupCodes, MfaSetup } from '@hawaleak/types'
import { mfaFailure, type MfaFailure } from './mfa-errors'
import { SIGN_IN_HEADERS } from './tokens'

/** What the setup step shows: the QR code (an SVG data URL) and the key to type by hand. */
export type MfaSetupView = { secret: string; qr: string }

export async function setupView(setup: MfaSetup): Promise<MfaSetupView> {
  const svg = await QRCode.toString(setup.otpauthUri, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
  return { secret: setup.secret, qr: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` }
}

type Result<T> = { ok: true; data: T } | { ok: false; error: MfaFailure }

/** Sign-in steps that run before there is a session: authorised by the challenge token. */
async function loginStep<T>(path: string, body: object): Promise<Result<T>> {
  const res = await fetch(`${process.env.API_URL}${path}`, {
    method: 'POST',
    headers: SIGN_IN_HEADERS,
    body: JSON.stringify(body),
    cache: 'no-store',
  }).catch(() => null)
  if (!res) return { ok: false, error: 'unavailable' }
  if (!res.ok) return { ok: false, error: await mfaFailure(res) }
  return { ok: true, data: ((await res.json()) as { data: T }).data }
}

/** Required mode, not yet enrolled: a new authenticator secret. */
export async function loginSetup(mfaToken: string): Promise<Result<MfaSetupView>> {
  const res = await loginStep<MfaSetup>('/auth/login/mfa/setup', { mfaToken })
  return res.ok ? { ok: true, data: await setupView(res.data) } : res
}

/** Required mode: the first code turns it on and returns the backup codes. */
export function loginEnable(mfaToken: string, code: string): Promise<Result<MfaBackupCodes>> {
  return loginStep<MfaBackupCodes>('/auth/login/mfa/enable', { mfaToken, code })
}

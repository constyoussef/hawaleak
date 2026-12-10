/** How a code step failed, from the API's answer. */
export type MfaFailure = 'invalid' | 'expired' | 'locked' | 'unavailable' | 'unknown'

export async function mfaFailure(res: Response): Promise<MfaFailure> {
  if (res.status === 429) return 'locked'
  if (res.status === 503) return 'unavailable'
  if (res.status === 401) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null
    return body?.message?.startsWith('Sign-in step expired') ? 'expired' : 'invalid'
  }
  if (res.status === 400) return 'invalid'
  return 'unknown'
}

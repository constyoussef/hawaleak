/** AI settings read from the environment at call time (names: README core, "Environment variables"). */
export const AI_ISSUER = 'hawaleak-api'
export const AI_SERVICE_AUDIENCE = 'hawaleak-ai'
export const AI_TOOLS_AUDIENCE = 'hawaleak-api-internal'
export const ASSERTION_TTL_S = 60
export const TOOL_TOKEN_MAX_TTL_S = 90
export const TOOL_TOKEN_GRACE_S = 30

const intFrom = (raw: string | undefined, fallback: number) => {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : fallback
}

export const aiServiceUrl = (env: NodeJS.ProcessEnv = process.env) =>
  env.AI_SERVICE_URL?.trim().replace(/\/+$/, '') || null

export const aiRequestTimeoutMs = (env: NodeJS.ProcessEnv = process.env) =>
  intFrom(env.AI_REQUEST_TIMEOUT_MS, 5000)

export const aiRunDeadlineS = (env: NodeJS.ProcessEnv = process.env) =>
  intFrom(env.AI_RUN_DEADLINE_S, 40)

/** A secret that is missing or shorter than 32 characters is refused at use. */
export function requireSecret(
  name: 'AI_SERVICE_SECRET' | 'AI_TOOLS_SECRET',
  env: NodeJS.ProcessEnv = process.env,
) {
  const v = env[name]
  if (!v || v.length < 32)
    throw new Error(`${name} must be set (at least 32 characters)`)
  if (v === env.JWT_SECRET)
    throw new Error(`${name} must differ from JWT_SECRET`)
  return v
}

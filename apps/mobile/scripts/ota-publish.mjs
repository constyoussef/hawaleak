#!/usr/bin/env node
/**
 * Safe EAS Update (OTA) publisher for @hawaleak/mobile.
 *
 * Explicitly disables Expo's local .env loading (EXPO_NO_DOTENV=1) and
 * injects the target channel's EXPO_PUBLIC_API_URL so localhost overrides in
 * apps/mobile/.env can never leak into a published OTA bundle.
 *
 * The one value carried over is the Mapbox public token
 * (EXPO_PUBLIC_MAPBOX_TOKEN, from the shell or else apps/mobile/.env), and
 * only when it is a real `pk.` token. Without it the map tab shows a list.
 *
 * Usage:
 *   node scripts/ota-publish.mjs production [--message "..."] [--dry-run]
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const CHANNEL_API_URLS = {
  production: 'https://api.hawaleak.com',
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const mobileDir = path.resolve(__dirname, '..')
const repoRoot = path.resolve(mobileDir, '../..')

const args = process.argv.slice(2).filter((arg) => arg !== '--')
const channel = args[0]

if (!channel || !CHANNEL_API_URLS[channel]) {
  console.error(
    `Usage: node scripts/ota-publish.mjs <${Object.keys(CHANNEL_API_URLS).join('|')}> [--message "..."] [--dry-run]`,
  )
  process.exit(1)
}

const dryRun = args.includes('--dry-run')
let message
for (let i = 1; i < args.length; i += 1) {
  if (args[i] === '--message' && args[i + 1]) {
    message = args[i + 1]
    i += 1
  } else if (args[i].startsWith('--message=')) {
    message = args[i].slice('--message='.length)
  }
}

if (!message) {
  message = execFileSync('git', ['log', '-1', '--pretty=%s'], {
    cwd: repoRoot,
    encoding: 'utf8',
  }).trim()
}

const MAPBOX_KEY = 'EXPO_PUBLIC_MAPBOX_TOKEN'
const isPublicMapboxToken = (v) => typeof v === 'string' && /^pk\.[\w-]+\.[\w-]+$/.test(v)

/** Shell first, then the single key from apps/mobile/.env (nothing else is read). */
function readMapboxToken() {
  if (process.env[MAPBOX_KEY]) return process.env[MAPBOX_KEY].trim()
  const envFile = path.join(mobileDir, '.env')
  if (!fs.existsSync(envFile)) return undefined
  const line = fs
    .readFileSync(envFile, 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${MAPBOX_KEY}=`))
  return line?.slice(MAPBOX_KEY.length + 1).trim().replace(/^['"]|['"]$/g, '')
}

const mapboxToken = readMapboxToken()

const targetApiUrl = CHANNEL_API_URLS[channel]
const sanitizedEnv = { ...process.env }
for (const key of Object.keys(sanitizedEnv)) {
  if (key.startsWith('EXPO_PUBLIC_')) {
    delete sanitizedEnv[key]
  }
}
sanitizedEnv.EXPO_NO_DOTENV = '1'
sanitizedEnv.EXPO_PUBLIC_API_URL = targetApiUrl
if (isPublicMapboxToken(mapboxToken)) {
  sanitizedEnv[MAPBOX_KEY] = mapboxToken
  console.log('Mapbox public token found: the map tab will show the map.')
} else {
  console.warn(
    `WARNING: no valid ${MAPBOX_KEY} (pk.…) in the shell or apps/mobile/.env; the map tab will fall back to a list.`,
  )
}

const nodeBinDir = path.dirname(process.execPath)
sanitizedEnv.PATH = sanitizedEnv.PATH
  ? `${nodeBinDir}${path.delimiter}${sanitizedEnv.PATH}`
  : nodeBinDir

console.log(`Building @hawaleak/types before bundling...`)
execFileSync('pnpm', ['--filter', '@hawaleak/types', 'build'], {
  cwd: repoRoot,
  env: sanitizedEnv,
  stdio: 'inherit',
})

function collectBundleFiles(dir) {
  const results = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectBundleFiles(fullPath))
    } else if (entry.name.endsWith('.hbc') || entry.name.endsWith('.js')) {
      results.push(fullPath)
    }
  }
  return results
}

if (dryRun) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hawaleak-ota-dryrun-'))
  try {
    console.log(
      `Dry-run exporting iOS bundle with EXPO_NO_DOTENV=1 and EXPO_PUBLIC_API_URL=${targetApiUrl}...`,
    )
    execFileSync(
      process.execPath,
      ['scripts/expo-cli.js', 'export', '--platform', 'ios', '--output-dir', tmpDir],
      {
        cwd: mobileDir,
        env: sanitizedEnv,
        stdio: 'inherit',
      },
    )

    const bundleFiles = collectBundleFiles(tmpDir)
    if (bundleFiles.length === 0) {
      throw new Error(`No exported .hbc or .js bundle files found in ${tmpDir}`)
    }

    let foundTargetUrl = false
    for (const file of bundleFiles) {
      const content = fs.readFileSync(file).toString('latin1')
      if (content.includes('localhost:4700')) {
        throw new Error(`Leaked localhost:4700 detected in exported bundle: ${file}`)
      }
      if (content.includes(targetApiUrl)) {
        foundTargetUrl = true
      }
    }

    if (sanitizedEnv[MAPBOX_KEY]) {
      const hasToken = bundleFiles.some((file) =>
        fs.readFileSync(file).toString('latin1').includes(sanitizedEnv[MAPBOX_KEY]),
      )
      if (!hasToken) {
        throw new Error(`${MAPBOX_KEY} was set but is missing from the exported bundle`)
      }
    }

    if (!foundTargetUrl) {
      throw new Error(
        `Expected ${targetApiUrl} was not found in exported bundle files (${bundleFiles.join(', ')})`,
      )
    }

    console.log(
      `Dry-run passed: verified ${targetApiUrl} in bundle and zero localhost:4700 occurrences across ${bundleFiles.length} file(s).`,
    )
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
} else {
  console.log(
    `Publishing EAS Update to channel "${channel}" with EXPO_PUBLIC_API_URL=${targetApiUrl}...`,
  )
  execFileSync(
    'eas',
    // eas-cli requires --environment with --non-interactive; the EAS
    // environment holds no EXPO_PUBLIC_* values, so the URL injected above wins.
    ['update', '--channel', channel, '--environment', channel, '--message', message, '--non-interactive'],
    {
      cwd: mobileDir,
      env: sanitizedEnv,
      stdio: 'inherit',
    },
  )
}

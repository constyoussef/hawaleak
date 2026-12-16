#!/usr/bin/env node
/**
 * Safe EAS Update (OTA) publisher for @hawaleak/mobile-delivery (Delivery rider app).
 *
 * Mirrors apps/mobile/scripts/ota-publish.mjs. Explicitly disables Expo's
 * local .env loading (EXPO_NO_DOTENV=1) and injects the target channel's
 * EXPO_PUBLIC_API_URL so localhost overrides in apps/mobile-delivery/.env can never
 * leak into a published OTA bundle.
 *
 * JS_BUILD (src/lib/appVersion.ts, the M1.1 version gate) must be higher
 * than the last build published to the channel, recorded in
 * ota-builds.json. A real publish writes the new value there: commit it.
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
const appDir = path.resolve(__dirname, '..')
const repoRoot = path.resolve(appDir, '../..')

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

// --- JS_BUILD check (M1.1): every OTA needs a higher build than the last one.
const buildsFile = path.join(appDir, 'ota-builds.json')
const appVersionSrc = fs.readFileSync(path.join(appDir, 'src/lib/appVersion.ts'), 'utf8')
const jsBuildMatch = /export const JS_BUILD = (\d+)/.exec(appVersionSrc)
if (!jsBuildMatch) {
  console.error('Could not read JS_BUILD from src/lib/appVersion.ts')
  process.exit(1)
}
const jsBuild = Number(jsBuildMatch[1])
const publishedBuilds = fs.existsSync(buildsFile) ? JSON.parse(fs.readFileSync(buildsFile, 'utf8')) : {}
const lastBuild = Number(publishedBuilds[channel] ?? 0)
if (jsBuild <= lastBuild) {
  console.error(
    `JS_BUILD is ${jsBuild} but ${channel} already has ${lastBuild}. Bump JS_BUILD in src/lib/appVersion.ts to ${lastBuild + 1}.`,
  )
  process.exit(1)
}
console.log(`JS_BUILD ${jsBuild} (last published to ${channel}: ${lastBuild}).`)

const targetApiUrl = CHANNEL_API_URLS[channel]
const sanitizedEnv = { ...process.env }
for (const key of Object.keys(sanitizedEnv)) {
  if (key.startsWith('EXPO_PUBLIC_')) {
    delete sanitizedEnv[key]
  }
}
sanitizedEnv.EXPO_NO_DOTENV = '1'
sanitizedEnv.EXPO_PUBLIC_API_URL = targetApiUrl
const nodeBinDir = path.dirname(process.execPath)
sanitizedEnv.PATH = sanitizedEnv.PATH
  ? `${nodeBinDir}${path.delimiter}${sanitizedEnv.PATH}`
  : nodeBinDir

// The app resolves these through their compiled dist/, so build them first
// (order matters: auth-core and api-client need @hawaleak/types).
for (const pkgName of ['types', 'tokens', 'i18n', 'auth-core', 'api-client']) {
  console.log(`Building @hawaleak/${pkgName} before bundling...`)
  execFileSync('pnpm', ['--filter', `@hawaleak/${pkgName}`, 'build'], {
    cwd: repoRoot,
    env: sanitizedEnv,
    stdio: 'inherit',
  })
}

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
        cwd: appDir,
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
      cwd: appDir,
      env: sanitizedEnv,
      stdio: 'inherit',
    },
  )
  publishedBuilds[channel] = jsBuild
  fs.writeFileSync(buildsFile, `${JSON.stringify(publishedBuilds, null, 2)}\n`)
  console.log(`Recorded JS_BUILD ${jsBuild} for ${channel} in ota-builds.json: commit it.`)
}

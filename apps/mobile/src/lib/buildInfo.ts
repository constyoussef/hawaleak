import Constants from 'expo-constants'
import type { LocaleCode } from '@hawaleak/i18n'
import { currentLocale } from '@/i18n/current'
import { formatText } from '@/i18n/formatText'
import * as Updates from 'expo-updates'
import { JS_BUILD } from './appVersion'

const LRI = '⁦'
const PDI = '⁩'

/** Wrap text so it keeps its left-to-right order inside an Arabic sentence. */
export const ltr = (text: string): string => `${LRI}${text}${PDI}`

/** "الإصدار 1.0.0 · بناء 9", Western digits, each number isolated from the Arabic. */
export function versionLabel(
  nativeVersion: string | undefined,
  jsBuild: number = JS_BUILD,
  locale: LocaleCode = currentLocale(),
): string {
  return formatText(locale).build.version({ version: ltr(nativeVersion || '0.0.0'), build: ltr(String(jsBuild)) })
}

export interface UpdatesInfo {
  updateId: string | null
  isEmbeddedLaunch: boolean
  channel: string | null
  runtimeVersion: string | null
  createdAt: Date | null
}

export interface BuildDetails {
  updateId: string
  channel: string
  runtimeVersion: string
  updateDate: string
}

const NONE = '—'
const pad = (n: number) => String(n).padStart(2, '0')

/** "2026-12-11 14:05" in the device's time zone; Western digits. */
export function formatUpdateDate(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return NONE
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Support/debug facts about the running bundle: short update id (or "مدمج"), channel, runtime, date. */
export function buildDetails(info: UpdatesInfo, locale: LocaleCode = currentLocale()): BuildDetails {
  return {
    updateId: info.isEmbeddedLaunch || !info.updateId ? formatText(locale).build.embedded : info.updateId.slice(0, 8),
    channel: info.channel || NONE,
    runtimeVersion: info.runtimeVersion || NONE,
    updateDate: formatUpdateDate(info.createdAt),
  }
}

/** Multi-line text for the long-press alert. */
export function buildDetailsText(details: BuildDetails, locale: LocaleCode = currentLocale()): string {
  const t = formatText(locale).build
  return [
    t.update({ value: ltr(details.updateId) }),
    t.channel({ value: ltr(details.channel) }),
    t.runtime({ value: ltr(details.runtimeVersion) }),
    t.updateDate({ value: ltr(details.updateDate) }),
  ].join('\n')
}

/** Reads the live values from expo-updates. */
export function currentBuildDetails(): BuildDetails {
  return buildDetails({
    updateId: Updates.updateId ?? null,
    isEmbeddedLaunch: Updates.isEmbeddedLaunch,
    channel: Updates.channel ?? null,
    runtimeVersion: Updates.runtimeVersion ?? null,
    createdAt: Updates.createdAt ?? null,
  })
}

/** The label for the installed native version plus the JS build. */
export function currentVersionLabel(): string {
  return versionLabel(Constants.expoConfig?.version)
}

import Constants from 'expo-constants'
import type {
  AiConversation,
  AiConversationDetail,
  AiRunStatus,
} from '@hawaleak/types'
import { apiBaseUrl, commonApiHeaders, ensureFreshAccessToken } from '@/lib/api'
import { appVersionHeader } from '@/lib/appVersion'
import * as aiApi from './api'
import { createStreamClient, type StreamFetch } from './streamClient'
import type { AiStreamClient } from './types'

/**
 * Everything the store needs from "the AI service": the stream and the few
 * REST calls a run needs. The live backend talks to the API; the sample
 * backend wraps the scripted client (dev only, and the tests).
 */
export interface AiBackend {
  readonly kind: 'live' | 'sample'
  stream: AiStreamClient
  createConversation: () => Promise<AiConversation>
  getConversation: (
    id: string,
    query?: { beforeMessageId?: string; limit?: number },
  ) => Promise<AiConversationDetail>
  getRun: (runId: string) => Promise<AiRunStatus>
  /** Asks the server to stop the run. The stream stays open and ends with `run.failed` (cancelled). */
  cancelRun: (runId: string) => Promise<void>
}

export function createLiveBackend(
  overrides: { fetch?: StreamFetch } = {},
): AiBackend {
  const nativeVersion = Constants.expoConfig?.version
  const stream = createStreamClient({
    // Expo's built-in fetch streams the response body (SDK 57); no SSE library needed. Loaded lazily so tests never touch the native module.
    fetch:
      overrides.fetch ??
      ((url, init) =>
        (
          require('expo/fetch') as {
            fetch: (u: string, i: unknown) => Promise<unknown>
          }
        ).fetch(url, init) as ReturnType<StreamFetch>),
    baseUrl: apiBaseUrl,
    getToken: (options) =>
      ensureFreshAccessToken(
        options?.forceRefresh ? Number.POSITIVE_INFINITY : 30,
      ),
    headers: commonApiHeaders,
    appVersion: () => appVersionHeader(nativeVersion),
  })
  return {
    kind: 'live',
    stream,
    createConversation: aiApi.createConversation,
    getConversation: aiApi.getConversation,
    getRun: aiApi.getRun,
    cancelRun: aiApi.cancelRun,
  }
}

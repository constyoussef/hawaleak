import { SetMetadata } from '@nestjs/common'
import type { AiToolName } from './tool-token'

export const AI_TOOL_KEY = 'ai_tool_name'

/** The tool a route serves; `InternalAiGuard` checks it against the token's `tools`. */
export const AiTool = (name: AiToolName) => SetMetadata(AI_TOOL_KEY, name)

/** Who is calling an internal tool route: a run, on behalf of a user. */
export interface AiCaller {
  kind: 'ai'
  userId: string
  runId: string
  conversationId: string
  tool: AiToolName
}

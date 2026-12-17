import type { AiApprovalRequiredPayload, AiHeartbeatPayload, AiRemovePartOp, AiSetLayoutOp, AiUpsertPartOp } from './events'
import type { AiUpdateConversationBody } from './conversation'
import type {
  AiAgentThinkingPayload,
  AiEvent,
  AiMessageDeltaPayload,
  AiRunCompletedPayload,
  AiRunFailedPayload,
  AiRunStartedPayload,
  AiToolCompletedPayload,
  AiToolStartedPayload,
} from './events'
import type {
  AiConversation,
  AiConversationDetail,
  AiConversationPage,
  AiMessage,
} from './conversation'
import type { AiAreaLocation, AiGpsLocation, AiNoLocation } from './location'
import type {
  AiActionProposalItem,
  AiActionProposalPayload,
  AiClarificationOption,
  AiClarificationPayload,
  AiErrorPayload,
  AiMapBounds,
  AiMapPayload,
  AiMapPin,
  AiNoticePayload,
  AiPlaceCardItem,
  AiPlaceCardsPayload,
  AiTextPart,
  AiTextPayload,
  AiPlaceCardsPart,
  AiMapPart,
  AiActionProposalPart,
  AiClarificationPart,
  AiNoticePart,
  AiErrorPart,
} from './parts'
import type { AiClientContext, AiCreateConversationBody, AiRunRequest } from './request'
import type { AiRunStatus, AiRunUsage } from './run'
import { shape, type AiWireShape } from './shape'


/**
 * Field lists of every public wire model, by the Pydantic class name(s) it
 * mirrors. The contract test (`apps/api/src/modules/ai/ai-contract.spec.ts`)
 * compares these with `services/ai/contracts/schema.json`. `required` means
 * the server always sends the key; `optional` means it may be absent.
 */
export const AI_WIRE_SHAPES: Readonly<Record<string, AiWireShape>> = {
  AiConversation: shape<AiConversation>()(['ConversationOut', 'Conversation'], {
    id: 'required',
    title: 'required',
    titleSource: 'required',
    status: 'required',
    createdAt: 'required',
    updatedAt: 'required',
    lastMessageAt: 'required',
    messageCount: 'required',
  }),
  AiConversationPage: shape<AiConversationPage>()(['ConversationPage'], {
    items: 'required',
    nextCursor: 'required',
  }),
  AiConversationDetail: shape<AiConversationDetail>()(['ConversationDetail'], {
    conversation: 'required',
    messages: 'required',
    hasMoreBefore: 'required',
  }),
  AiMessage: shape<AiMessage>()(['MessageOut', 'Message'], {
    id: 'required',
    seq: 'required',
    role: 'required',
    status: 'required',
    runId: 'required',
    createdAt: 'required',
    parts: 'required',
  }),
  AiRunStatus: shape<AiRunStatus>()(['RunStatusOut', 'RunStatus'], {
    id: 'required',
    conversationId: 'required',
    state: 'required',
    phase: 'required',
    createdAt: 'required',
    startedAt: 'required',
    finishedAt: 'required',
    deadlineAt: 'required',
    failureReason: 'required',
    userMessageId: 'required',
    assistantMessageId: 'required',
    lastEventSeq: 'required',
    usage: 'required',
  }),
  AiRunUsage: shape<AiRunUsage>()(['RunUsageOut', 'RunUsage'], {
    planningIterations: 'required',
    toolCalls: 'required',
    inputTokens: 'required',
    outputTokens: 'required',
  }),
  AiClientContext: shape<AiClientContext>()(['ClientContext'], {
    locale: 'required',
    appVersion: 'required',
  }),
  AiRunRequest: shape<AiRunRequest>()(['StartRunIn'], {
    runId: 'required',
    text: 'required',
    location: 'required',
    clientContext: 'required',
    toolToken: 'required',
    toolTokenExp: 'required', clientMessageId: 'optional',
  }),
  AiGpsLocation: shape<AiGpsLocation>()(['GpsLocation'], {
    mode: 'required',
    lat: 'required',
    lng: 'required',
    accuracyM: 'required',
    capturedAt: 'required',
  }),
  AiAreaLocation: shape<AiAreaLocation>()(['AreaLocation'], {
    mode: 'required',
    areaSlug: 'required',
  }),
  AiNoLocation: shape<AiNoLocation>()(['NoLocation'], { mode: 'required' }),
  AiRunStartedEvent: eventShape('RunStartedEvent'),
  AiAgentThinkingEvent: eventShape('AgentThinkingEvent'),
  AiToolStartedEvent: eventShape('ToolStartedEvent'),
  AiToolCompletedEvent: eventShape('ToolCompletedEvent'),
  AiMessageDeltaEvent: eventShape('MessageDeltaEvent'),
  AiWorkspaceUpdatedEvent: eventShape('WorkspaceUpdatedEvent'),
  AiApprovalRequiredEvent: eventShape('ApprovalRequiredEvent'),
  AiRunCompletedEvent: eventShape('RunCompletedEvent'),
  AiRunFailedEvent: eventShape('RunFailedEvent'),
  AiHeartbeatEvent: eventShape('HeartbeatEvent'),
  AiUpsertPartOp: shape<AiUpsertPartOp>()(['UpsertPartOp'], { op: 'required', part: 'required' }),
  AiRemovePartOp: shape<AiRemovePartOp>()(['RemovePartOp'], { op: 'required', partId: 'required' }),
  AiSetLayoutOp: shape<AiSetLayoutOp>()(['SetLayoutOp'], { op: 'required', layout: 'required' }),
  AiApprovalRequiredPayload: shape<AiApprovalRequiredPayload>()(['ApprovalRequiredPayload'], {
    approvalId: 'required', actionType: 'required', summaryKey: 'required', summaryParams: 'required', expiresAt: 'required',
  }),
  AiHeartbeatPayload: shape<AiHeartbeatPayload>()(['HeartbeatPayload'], {}),
  AiCreateConversationBody: shape<AiCreateConversationBody>()(['CreateConversationIn'], { title: 'optional' }),
  AiUpdateConversationBody: shape<AiUpdateConversationBody>()(['PatchConversationIn'], { title: 'optional', status: 'optional' }),
  AiRunStartedPayload: shape<AiRunStartedPayload>()(['RunStartedPayload'], {
    userMessageId: 'required',
    assistantMessageId: 'required',
    state: 'required',
    startedAt: 'required',
    deadlineAt: 'required',
    locale: 'required',
  }),
  AiAgentThinkingPayload: shape<AiAgentThinkingPayload>()(
    ['AgentThinkingPayload'],
    { phase: 'required', statusKey: 'required', iteration: 'required' },
  ),
  AiToolStartedPayload: shape<AiToolStartedPayload>()(['ToolStartedPayload'], {
    toolExecutionId: 'required',
    tool: 'required',
    statusKey: 'required',
  }),
  AiToolCompletedPayload: shape<AiToolCompletedPayload>()(
    ['ToolCompletedPayload'],
    {
      toolExecutionId: 'required',
      tool: 'required',
      ok: 'required',
      durationMs: 'required',
      resultCount: 'required',
      failureKind: 'required',
    },
  ),
  AiMessageDeltaPayload: shape<AiMessageDeltaPayload>()(
    ['MessageDeltaPayload'],
    {
      messageId: 'required',
      partId: 'required',
      ordinal: 'required',
      textDelta: 'required',
    },
  ),
  AiRunCompletedPayload: shape<AiRunCompletedPayload>()(
    ['RunCompletedPayload'],
    {
      state: 'required',
      assistantMessageId: 'required',
      outcome: 'required',
      toolCalls: 'required',
      durationMs: 'required',
      completedAt: 'required',
    },
  ),
  AiRunFailedPayload: shape<AiRunFailedPayload>()(['RunFailedPayload'], {
    state: 'required',
    reason: 'required',
    errorKey: 'required',
    retryable: 'required',
    hasPartialParts: 'required',
    failedAt: 'required',
  }),
  AiTextPayload: shape<AiTextPayload>()(['TextPayload'], {
    text: 'required',
    suggestions: 'optional',
  }),
  AiPlaceCardItem: shape<AiPlaceCardItem>()(['PlaceCardItem'], {
    placeId: 'required',
    name: 'required',
    nameAr: 'required',
    categorySlug: 'required',
    lat: 'required',
    lng: 'required',
    distanceKm: 'required',
    distanceKind: 'required',
    openNow: 'required',
    closesAt: 'required',
    opensAt: 'required',
    phone: 'required',
    whatsapp: 'required',
    matchReason: 'required',
    matchedOffering: 'required',
    availability: 'required',
    availabilityCheckedAt: 'required',
    confidence: 'required',
  }),
  AiPlaceCardsPayload: shape<AiPlaceCardsPayload>()(['PlaceCardsPayload'], {
    items: 'required',
    headingKey: 'required',
    searchedRadiusKm: 'required',
  }),
  AiMapPin: shape<AiMapPin>()(['MapPin'], {
    placeId: 'required',
    lat: 'required',
    lng: 'required',
    rank: 'required',
  }),
  AiMapBounds: shape<AiMapBounds>()(['MapBounds'], {
    south: 'required',
    west: 'required',
    north: 'required',
    east: 'required',
  }),
  AiMapPayload: shape<AiMapPayload>()(['MapPayload'], {
    pins: 'required',
    bounds: 'required',
    showUserLocation: 'required',
  }),
  AiActionProposalItem: shape<AiActionProposalItem>()(['ActionProposalItem'], {
    action: 'required',
    placeId: 'required',
    labelKey: 'required',
  }),
  AiActionProposalPayload: shape<AiActionProposalPayload>()(
    ['ActionProposalPayload'],
    { items: 'required' },
  ),
  AiClarificationOption: shape<AiClarificationOption>()(
    ['ClarificationOption'],
    { id: 'required', labelKey: 'required', label: 'required' },
  ),
  AiClarificationPayload: shape<AiClarificationPayload>()(
    ['ClarificationPayload'],
    {
      askFor: 'required',
      questionKey: 'required',
      text: 'required',
      options: 'required',
      allowFreeText: 'required',
    },
  ),
  AiNoticePayload: shape<AiNoticePayload>()(['NoticePayload'], {
    noticeKey: 'required',
    level: 'required',
    params: 'required',
  }),
  AiErrorPayload: shape<AiErrorPayload>()(['ErrorPayload'], {
    errorKey: 'required',
    retryable: 'required',
  }),
  AiTextPart: partShape<AiTextPart>('TextPart'),
  AiPlaceCardsPart: partShape<AiPlaceCardsPart>('PlaceCardsPart'),
  AiMapPart: partShape<AiMapPart>('MapPart'),
  AiActionProposalPart: partShape<AiActionProposalPart>('ActionProposalPart'),
  AiClarificationPart: partShape<AiClarificationPart>('ClarificationPart'),
  AiNoticePart: partShape<AiNoticePart>('NoticePart'),
  AiErrorPart: partShape<AiErrorPart>('ErrorPart'),
}

function partShape<
  T extends {
    partId: string
    messageId: string
    ordinal: number
    type: string
    schemaVersion: 1
    payload: unknown
    createdAt: string
  },
>(model: string): AiWireShape {
  return shape<T>()([model], {
    partId: 'required',
    messageId: 'required',
    ordinal: 'required',
    type: 'required',
    schemaVersion: 'required',
    payload: 'required',
    createdAt: 'required',
  } as Record<Extract<keyof T, string>, 'required'>)
}

function eventShape(model: string): AiWireShape {
  return shape<AiEvent<'heartbeat', never>>()([model], {
    id: 'required', runId: 'required', conversationId: 'required', seq: 'required', at: 'required', type: 'required', payload: 'required',
  })
}

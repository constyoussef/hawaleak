import type { AiBackend } from './backend'
import type { MockStreamClient } from './mockStream'

const NOW = () => new Date().toISOString()

/** The scripted client as a backend: no network, fictional data. Dev toggle and tests only. */
export function createSampleBackend(client: MockStreamClient): AiBackend {
  return {
    kind: 'sample',
    stream: client,
    createConversation: async () => ({
      id: 'sample-conversation',
      title: null,
      titleSource: 'auto',
      status: 'active',
      createdAt: NOW(),
      updatedAt: NOW(),
      lastMessageAt: null,
      messageCount: 0,
    }),
    getConversation: async (id) => ({
      conversation: {
        id,
        title: null,
        titleSource: 'auto',
        status: 'active',
        createdAt: NOW(),
        updatedAt: NOW(),
        lastMessageAt: null,
        messageCount: 0,
      },
      messages: [],
      hasMoreBefore: false,
    }),
    getRun: async (runId) => {
      throw new Error(`no run ${runId} in sample mode`)
    },
    cancelRun: async (runId) => client.cancel(runId),
  }
}

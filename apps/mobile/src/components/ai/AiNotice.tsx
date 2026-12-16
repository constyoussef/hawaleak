import { Banner } from '@/components/ui'
import { aiKey } from '@/i18n/ai'
import type { NoticePayload } from '@/lib/ai/types'

/** A notice part: info or warning, worded by key (`ai.notice.<noticeKey>`). */
export function AiNotice({ payload }: { payload: NoticePayload }) {
  return (
    <Banner
      variant={payload.level === 'warning' ? 'warning' : 'info'}
      message={aiKey(`ai.notice.${payload.noticeKey}`, payload.params)}
    />
  )
}

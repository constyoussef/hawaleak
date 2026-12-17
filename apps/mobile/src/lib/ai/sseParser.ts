/**
 * Server-sent events, bytes already decoded to text (streaming-protocol.md
 * section 2). Transport independent: feed it whatever chunks arrive, in any
 * split, and it returns the frames completed so far.
 */

export interface SseFrame {
  /** The `id:` line; absent on a heartbeat. */
  id?: string
  /** The `event:` line; absent means the default `message`. */
  event?: string
  /** The `data:` lines joined with a newline. */
  data: string
  /** The `retry:` hint in milliseconds, when one came with the frame. */
  retry?: number
}

export interface SseParser {
  /** Feed the next piece of text; returns every frame it completed. */
  push: (chunk: string) => SseFrame[]
}

export function createSseParser(): SseParser {
  let buffer = ''
  let skipLf = false // the previous chunk ended with a CR
  let id: string | undefined
  let event: string | undefined
  let retry: number | undefined
  let data: string[] = []
  let hasData = false

  const dispatch = (out: SseFrame[]) => {
    // A block with only comments, `retry:` or an `id:` and no data is not an event.
    if (hasData) {
      const frame: SseFrame = { data: data.join('\n') }
      if (id !== undefined) frame.id = id
      if (event !== undefined) frame.event = event
      if (retry !== undefined) frame.retry = retry
      out.push(frame)
    }
    id = undefined
    event = undefined
    retry = undefined
    data = []
    hasData = false
  }

  const line = (text: string, out: SseFrame[]) => {
    if (text === '') return dispatch(out)
    if (text.startsWith(':')) return // comment (`: stream-open`)
    const colon = text.indexOf(':')
    const field = colon === -1 ? text : text.slice(0, colon)
    let value = colon === -1 ? '' : text.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    switch (field) {
      case 'id':
        // A NUL in an id is ignored by the spec; the app never sends one.
        id = value
        break
      case 'event':
        event = value
        break
      case 'data':
        data.push(value)
        hasData = true
        break
      case 'retry':
        if (/^\d+$/.test(value)) retry = Number(value)
        break
      default:
        break // unknown fields are ignored
    }
  }

  return {
    push(chunk) {
      const out: SseFrame[] = []
      let text = buffer + chunk
      buffer = ''
      if (skipLf && text.startsWith('\n')) text = text.slice(1)
      skipLf = false
      let start = 0
      for (let i = 0; i < text.length; i += 1) {
        const ch = text[i]
        if (ch !== '\n' && ch !== '\r') continue
        line(text.slice(start, i), out)
        if (ch === '\r') {
          if (text[i + 1] === '\n') i += 1
          else if (i + 1 === text.length) skipLf = true
        }
        start = i + 1
      }
      buffer = text.slice(start)
      return out
    },
  }
}

import { createSseParser } from '../sseParser'
import { decodeFrame } from '../decode'

describe('createSseParser', () => {
  it('parses a frame with id, event and data', () => {
    const p = createSseParser()
    expect(p.push('id: run:3\nevent: workspace.updated\ndata: {"a":1}\n\n')).toEqual([
      { id: 'run:3', event: 'workspace.updated', data: '{"a":1}' },
    ])
  })

  it('handles a frame split at every possible byte', () => {
    const text = 'retry: 3000\n: stream-open\n\nid: r:1\nevent: run.started\ndata: {"x":"é"}\n\n'
    for (let cut = 1; cut < text.length; cut += 1) {
      const p = createSseParser()
      const frames = [...p.push(text.slice(0, cut)), ...p.push(text.slice(cut))]
      expect(frames).toEqual([{ id: 'r:1', event: 'run.started', data: '{"x":"é"}' }])
    }
  })

  it('joins multi-line data with a newline', () => {
    const p = createSseParser()
    expect(p.push('event: x\ndata: one\ndata: two\ndata:three\n\n')).toEqual([
      { event: 'x', data: 'one\ntwo\nthree' },
    ])
  })

  it('ignores comments, retry-only blocks and unknown fields', () => {
    const p = createSseParser()
    expect(p.push(': stream-open\n\nretry: 3000\n\nfoo: bar\n\n')).toEqual([])
  })

  it('returns a heartbeat as a frame without an id', () => {
    const p = createSseParser()
    const [frame] = p.push('event: heartbeat\ndata: {"id":"r:0","type":"heartbeat","runId":"r","conversationId":"c","seq":0,"at":"t","payload":{}}\n\n')
    expect(frame?.id).toBeUndefined()
    expect(frame?.event).toBe('heartbeat')
    expect(decodeFrame(frame!)?.type).toBe('heartbeat')
  })

  it('accepts CRLF and a CR LF pair split across chunks', () => {
    const p = createSseParser()
    expect([...p.push('id: a\r'), ...p.push('\ndata: 1\r\n\r'), ...p.push('\n')]).toEqual([{ id: 'a', data: '1' }])
  })

  it('returns two frames from one chunk, in order, and keeps a partial for the next', () => {
    const p = createSseParser()
    expect(p.push('id: r:1\ndata: a\n\nid: r:2\ndata: b\n\nid: r:3\ndata: c')).toEqual([
      { id: 'r:1', data: 'a' },
      { id: 'r:2', data: 'b' },
    ])
    expect(p.push('\n\n')).toEqual([{ id: 'r:3', data: 'c' }])
  })
})

describe('decodeFrame', () => {
  it('rejects bad JSON and a wrong envelope, keeps an unknown type', () => {
    expect(decodeFrame({ data: 'not json' })).toBeNull()
    expect(decodeFrame({ data: '{"type":"x"}' })).toBeNull()
    const unknown = { id: 'r:2', type: 'future.thing', runId: 'r', conversationId: 'c', seq: 2, at: 't', payload: {} }
    expect(decodeFrame({ data: JSON.stringify(unknown) })?.type).toBe('future.thing')
  })
})

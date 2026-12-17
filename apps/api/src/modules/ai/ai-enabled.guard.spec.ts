import 'reflect-metadata'
import { NotFoundException } from '@nestjs/common'
import { GUARDS_METADATA } from '@nestjs/common/constants'
import { AiEnabledGuard, aiEnabled } from './ai-enabled.guard'
import { AiController } from './ai.controller'
import { AiRunsController } from './ai-runs.controller'
import { AiToolsController } from './internal/ai-tools.controller'

describe('AI flag', () => {
  const saved = process.env.AI
  afterEach(() => (saved === undefined ? delete process.env.AI : (process.env.AI = saved)))

  it('is off by default', () => {
    expect(aiEnabled({})).toBe(false)
  })

  it.each(['on', ' ON ', 'On'])('is on for %p', (v) => {
    expect(aiEnabled({ AI: v })).toBe(true)
  })

  it.each(['off', '', 'true', '1', 'yes', 'onn'])('is off for %p', (v) => {
    expect(aiEnabled({ AI: v })).toBe(false)
  })

  it('the guard answers 404 while off and lets the request on when on', () => {
    const guard = new AiEnabledGuard()
    delete process.env.AI
    expect(() => guard.canActivate()).toThrow(NotFoundException)
    process.env.AI = 'off'
    expect(() => guard.canActivate()).toThrow(NotFoundException)
    process.env.AI = ' ON '
    expect(guard.canActivate()).toBe(true)
  })

  it('is the first guard on every AI controller', () => {
    for (const c of [AiController, AiRunsController, AiToolsController]) {
      const guards = Reflect.getMetadata(GUARDS_METADATA, c) as unknown[]
      expect(guards[0]).toBe(AiEnabledGuard)
    }
  })
})

import 'reflect-metadata'
import { BadRequestException, ExecutionContext, NotFoundException } from '@nestjs/common'
import { GUARDS_METADATA } from '@nestjs/common/constants'
import { Reflector } from '@nestjs/core'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { PlanItemStatus, PlanSection, UserRole, type PlanItem as Row } from '@prisma/client'
import { PermissionGuard } from '../auth/permission.guard'
import { CreatePlanItemDto, UpdatePlanItemDto } from './dto/plan.dto'
import { PlanController } from './plan.controller'
import { PlanService } from './plan.service'

const row = (over: Partial<Row> = {}): Row => ({
  id: 'p1',
  section: PlanSection.FIELD,
  titleAr: 'عنوان',
  titleEn: 'Title',
  owner: 'Founder',
  dueDate: null,
  status: PlanItemStatus.TODO,
  note: null,
  metric: null,
  sortOrder: 10,
  doneAt: null,
  updatedById: null,
  createdAt: new Date('2026-12-01T00:00:00Z'),
  updatedAt: new Date('2026-12-01T00:00:00Z'),
  ...over,
})

const REPORT = {
  places: { total: 2 },
  verifiedHoursAndPhone: { percent: 40 },
  claimed: { percent: null },
  beta: { installs: 12 },
  collection: { addedThisWeek: 7 },
}

function setup(rows: Row[] = []) {
  const prisma = {
    planItem: {
      findMany: jest.fn().mockResolvedValue(rows),
      findUnique: jest.fn().mockImplementation(async ({ where }: { where: { id: string } }) => rows.find((r) => r.id === where.id) ?? null),
      update: jest.fn().mockImplementation(async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => ({
        ...rows.find((r) => r.id === where.id)!,
        ...data,
      })),
      create: jest.fn().mockImplementation(async ({ data }: { data: Partial<Row> }) => row({ id: 'new', ...data })),
      aggregate: jest.fn().mockResolvedValue({ _max: { sortOrder: 220 } }),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  }
  const targets = { report: jest.fn().mockResolvedValue(REPORT) }
  return { prisma, targets, service: new PlanService(prisma as never, targets as never) }
}

describe('PlanService.list', () => {
  it('orders by section order, then sortOrder', async () => {
    const { service } = setup([
      row({ id: 'a', section: PlanSection.SETUP, sortOrder: 5 }),
      row({ id: 'b', section: PlanSection.BETA, sortOrder: 30 }),
      row({ id: 'c', section: PlanSection.FIELD, sortOrder: 20 }),
      row({ id: 'd', section: PlanSection.BETA, sortOrder: 10 }),
      row({ id: 'e', section: PlanSection.BUSINESS, sortOrder: 1 }),
    ])
    const { items } = await service.list()
    expect(items.map((i) => i.id)).toEqual(['c', 'd', 'b', 'a', 'e'])
  })

  it('counts overdue against today in Cairo, not UTC, and never counts DONE', async () => {
    // 2026-12-30 22:30 UTC is already 2026-12-31 in Cairo (UTC+2).
    const now = new Date('2026-12-30T22:30:00Z')
    const { service } = setup([
      row({ id: 'late', dueDate: new Date('2026-12-30T00:00:00Z') }), // overdue in Cairo, not in UTC
      row({ id: 'today', dueDate: new Date('2026-12-31T00:00:00Z') }), // due today: not overdue
      row({ id: 'doneLate', dueDate: new Date('2026-12-01T00:00:00Z'), status: PlanItemStatus.DONE }),
      row({ id: 'wip', dueDate: new Date('2026-12-02T00:00:00Z'), status: PlanItemStatus.IN_PROGRESS }),
      row({ id: 'nodue' }),
    ])
    const res = await service.list(now)
    expect(res.today).toBe('2026-12-31')
    expect(res.summary).toEqual({ total: 5, done: 1, inProgress: 1, overdue: 2 })
    expect(res.items.find((i) => i.id === 'late')?.dueDate).toBe('2026-12-30')
  })

  it('fetches one targets report for all metric items, and gives each its live value and target', async () => {
    const { service, targets } = setup([
      row({ id: 'a', metric: 'PLACES_COLLECTED' }),
      row({ id: 'b', metric: 'VERIFIED_HOURS_PHONE_PCT' }),
      row({ id: 'c', metric: 'CLAIMED_PCT' }),
      row({ id: 'd', metric: 'BETA_INSTALLS' }),
      row({ id: 'e', metric: 'ADDED_THIS_WEEK' }),
      row({ id: 'f', metric: null }),
    ])
    const { items } = await service.list()
    expect(targets.report).toHaveBeenCalledTimes(1)
    const mv = Object.fromEntries(items.map((i) => [i.id, i.metricValue]))
    expect(mv.a).toEqual({ metric: 'PLACES_COLLECTED', value: 2, unit: 'count', target: null })
    expect(mv.b).toEqual({ metric: 'VERIFIED_HOURS_PHONE_PCT', value: 40, unit: 'percent', target: 95 })
    expect(mv.c).toEqual({ metric: 'CLAIMED_PCT', value: null, unit: 'percent', target: 30 })
    expect(mv.d).toEqual({ metric: 'BETA_INSTALLS', value: 12, unit: 'count', target: 50 })
    expect(mv.e).toEqual({ metric: 'ADDED_THIS_WEEK', value: 7, unit: 'count', target: 30 })
    expect(mv.f).toBeNull()
  })

  it('skips the targets report when no item has a metric, and survives it failing', async () => {
    const none = setup([row()])
    await none.service.list()
    expect(none.targets.report).not.toHaveBeenCalled()

    const failing = setup([row({ metric: 'BETA_INSTALLS' })])
    failing.targets.report.mockRejectedValue(new NotFoundException('Unknown area'))
    const { items } = await failing.service.list()
    expect(items[0].metricValue).toBeNull()
  })
})

describe('PlanService.update', () => {
  const NOW = new Date('2026-12-20T10:00:00Z')

  it('stamps doneAt when set to DONE, and records the updater', async () => {
    const { service, prisma } = setup([row()])
    const res = await service.update('u1', 'p1', { status: PlanItemStatus.DONE }, NOW)
    expect(prisma.planItem.update.mock.calls[0][0].data).toMatchObject({ status: 'DONE', doneAt: NOW, updatedById: 'u1' })
    expect(res.doneAt).toBe(NOW.toISOString())
  })

  it('keeps the first stamp when DONE is set again', async () => {
    const { service, prisma } = setup([row({ status: PlanItemStatus.DONE, doneAt: new Date('2026-12-01T00:00:00Z') })])
    await service.update('u1', 'p1', { status: PlanItemStatus.DONE, note: 'x' }, NOW)
    expect(prisma.planItem.update.mock.calls[0][0].data).not.toHaveProperty('doneAt')
  })

  it('clears doneAt when leaving DONE', async () => {
    const { service, prisma } = setup([row({ status: PlanItemStatus.DONE, doneAt: new Date('2026-12-01T00:00:00Z') })])
    const res = await service.update('u1', 'p1', { status: PlanItemStatus.IN_PROGRESS }, NOW)
    expect(prisma.planItem.update.mock.calls[0][0].data.doneAt).toBeNull()
    expect(res.doneAt).toBeNull()
  })

  it('leaves doneAt alone when the status is not changed', async () => {
    const { service, prisma } = setup([row()])
    await service.update('u1', 'p1', { note: 'hello', owner: null }, NOW)
    const data = prisma.planItem.update.mock.calls[0][0].data
    expect(data).not.toHaveProperty('doneAt')
    expect(data).toMatchObject({ note: 'hello', owner: null })
  })

  it('sets and clears the due date, and rejects a day that does not exist', async () => {
    const { service, prisma } = setup([row()])
    await service.update('u1', 'p1', { dueDate: '2027-01-07' })
    expect(prisma.planItem.update.mock.calls[0][0].data.dueDate).toEqual(new Date('2027-01-07T00:00:00Z'))
    await service.update('u1', 'p1', { dueDate: null })
    expect(prisma.planItem.update.mock.calls[1][0].data.dueDate).toBeNull()
    await expect(service.update('u1', 'p1', { dueDate: '2027-02-30' })).rejects.toBeInstanceOf(BadRequestException)
  })

  it('404s on an unknown item', async () => {
    const { service } = setup([])
    await expect(service.update('u1', 'nope', { note: 'x' })).rejects.toBeInstanceOf(NotFoundException)
  })
})

describe('PlanService create and remove', () => {
  it('appends after the highest sortOrder and records the creator', async () => {
    const { service, prisma } = setup()
    await service.create('u1', { section: PlanSection.BETA, titleAr: 'ع', titleEn: 'E' })
    expect(prisma.planItem.create.mock.calls[0][0].data).toMatchObject({ sortOrder: 230, updatedById: 'u1', metric: null, dueDate: null })
  })

  it('404s when deleting an unknown item', async () => {
    const { service, prisma } = setup()
    prisma.planItem.deleteMany.mockResolvedValue({ count: 0 })
    await expect(service.remove('nope')).rejects.toBeInstanceOf(NotFoundException)
  })
})

describe('plan DTOs', () => {
  const create = (o: object) => validate(plainToInstance(CreatePlanItemDto, o))
  const update = (o: object) => validate(plainToInstance(UpdatePlanItemDto, o))
  const ok = { section: 'BETA', titleAr: 'ع', titleEn: 'E' }

  it('accepts a minimal create and a full one', async () => {
    expect(await create(ok)).toHaveLength(0)
    expect(await create({ ...ok, owner: 'Founder', dueDate: '2027-01-07', note: 'n', metric: 'CLAIMED_PCT' })).toHaveLength(0)
  })

  it('rejects titles over 200 chars, empty titles, a note over 2000 and bad enums or days', async () => {
    expect(await create({ ...ok, titleAr: 'a'.repeat(201) })).not.toHaveLength(0)
    expect(await create({ ...ok, titleEn: '   ' })).not.toHaveLength(0)
    expect(await create({ ...ok, note: 'n'.repeat(2001) })).not.toHaveLength(0)
    expect(await create({ ...ok, section: 'NOPE' })).not.toHaveLength(0)
    expect(await create({ ...ok, metric: 'NOPE' })).not.toHaveLength(0)
    expect(await create({ ...ok, dueDate: '07/01/2027' })).not.toHaveLength(0)
    expect(await create({ ...ok, titleEn: 'a'.repeat(200), note: 'n'.repeat(2000) })).toHaveLength(0)
  })

  it('update: partial bodies pass; a blank note or due date becomes null; bad status fails', async () => {
    expect(await update({})).toHaveLength(0)
    expect(await update({ status: 'DONE' })).toHaveLength(0)
    expect(await update({ status: 'WAT' })).not.toHaveLength(0)
    const dto = plainToInstance(UpdatePlanItemDto, { note: '  ', dueDate: '', owner: '' })
    expect(await validate(dto)).toHaveLength(0)
    expect(dto).toMatchObject({ note: null, dueDate: null, owner: null })
    expect(await update({ sortOrder: -1 })).not.toHaveLength(0)
    expect(await update({ titleAr: '' })).not.toHaveLength(0)
  })
})

describe('PlanController guards', () => {
  const guard = new PermissionGuard(new Reflector())
  const handlers = ['list', 'create', 'update', 'remove'] as const
  const ctx = (h: (typeof handlers)[number], u?: object) =>
    ({
      getHandler: () => PlanController.prototype[h],
      getClass: () => PlanController,
      switchToHttp: () => ({ getRequest: () => ({ user: u }) }),
    }) as unknown as ExecutionContext

  it.each(handlers)('%s is behind JwtAuthGuard then PermissionGuard', (h) => {
    const guards = (Reflect.getMetadata(GUARDS_METADATA, PlanController.prototype[h]) as { name: string }[]).map((g) => g.name)
    expect(guards).toEqual(['JwtAuthGuard', 'PermissionGuard'])
  })

  it.each(handlers)('%s refuses anonymous, USER, PLACE_OWNER and DATA_ENTRY; ADMIN needs the admin app', (h) => {
    expect(guard.canActivate(ctx(h, undefined))).toBe(false)
    for (const role of [UserRole.USER, UserRole.PLACE_OWNER, UserRole.DATA_ENTRY]) {
      expect(guard.canActivate(ctx(h, { role, aud: 'admin' }))).toBe(false)
    }
    expect(() => guard.canActivate(ctx(h, { role: UserRole.ADMIN, aud: 'app' }))).toThrow()
    expect(guard.canActivate(ctx(h, { role: UserRole.ADMIN, aud: 'admin' }))).toBe(true)
  })

  it('passes the token subject to the service', async () => {
    const plan = { create: jest.fn().mockResolvedValue({}), update: jest.fn().mockResolvedValue({}), remove: jest.fn().mockResolvedValue(undefined) }
    const ctrl = new PlanController(plan as never)
    await ctrl.create({ user: { sub: 'u9' } } as never, { section: 'BETA', titleAr: 'a', titleEn: 'b' } as never)
    await ctrl.update({ user: { sub: 'u9' } } as never, 'p1', { status: 'DONE' })
    expect(plan.create.mock.calls[0][0]).toBe('u9')
    expect(plan.update.mock.calls[0].slice(0, 2)).toEqual(['u9', 'p1'])
  })
})

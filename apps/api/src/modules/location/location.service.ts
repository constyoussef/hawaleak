import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { locationProposedSchema } from '@hawaleak/types'
import {
  ChangeSource,
  EvidenceKind,
  EvidenceSource,
  EvidenceStatus,
  LocationStatus,
  LocationTargetType,
  Prisma,
  UserRole,
  type LocationEvidence,
} from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { AreaService } from '../area/area.service'
import { roleHas } from '../auth/permissions'
import { audit } from '../business/memberships'
import { assertBuildingArea, bad, resolvePlaceLinks } from '../buildings/place-links'
import { diffFields, type ChangeActor } from '../changes/change-diff'
import { ChangesService, type ChangeMeta } from '../changes/changes.service'
import { pinMoveData, pointMoved } from '../places/pin'
import {
  DISPUTE_DISTANCE_M,
  DISPUTING_KINDS,
  FIELDS_BY_TARGET,
  POINT_KINDS,
  effectiveProposal,
  sourceForEvidence,
  submitProblem,
} from './location-rules'

type Tx = Prisma.TransactionClient

export interface LocationTarget {
  type: LocationTargetType
  id: string
}

/** Who acts: the id and role of a signed-in account. */
export interface LocationActor {
  sub: string
  role: UserRole
}

export interface SubmitEvidenceInput {
  target: LocationTarget
  kind: EvidenceKind
  source: EvidenceSource
  lat?: number | null
  lng?: number | null
  accuracyM?: number | null
  capturedAt?: Date | null
  photoKey?: string | null
  photoUrl?: string | null
  proposed?: unknown
  checks?: Prisma.InputJsonValue | null
  correctionId?: string | null
}

export interface AcceptOptions {
  /** Write the evidence's proposal (point, address, links) to the target. */
  apply: boolean
  /** Mark the target's location VERIFIED (by this reviewer, now). */
  verify: boolean
  reason?: string
}

const TABLE: Record<LocationTargetType, string> = {
  PLACE: '"Place"',
  BUILDING: '"Building"',
  ENTRANCE: '"BuildingEntrance"',
}

const conflict = (code: string, message: string) =>
  new ConflictException({ statusCode: 409, code, message, error: 'Conflict' })

/** The target columns of an evidence row (exactly one is set, by a CHECK). */
export function targetOfEvidence(ev: {
  targetType: LocationTargetType
  placeId: string | null
  buildingId: string | null
  entranceId: string | null
}): LocationTarget {
  const id =
    ev.targetType === 'PLACE'
      ? ev.placeId
      : ev.targetType === 'BUILDING'
        ? ev.buildingId
        : ev.entranceId
  return { type: ev.targetType, id: id as string }
}

const targetColumns = (t: LocationTarget) =>
  t.type === 'PLACE'
    ? { placeId: t.id }
    : t.type === 'BUILDING'
      ? { buildingId: t.id }
      : { entranceId: t.id }

const roundM = (m: number) => Math.round(m)

/**
 * Location evidence and its decisions (BL2a, ADR-053). The one place that
 * moves a pin's trust state: submit evidence, accept it (optionally applying
 * its proposal and verifying), reject it, dispute and resolve.
 *
 * Rules that hold throughout:
 * - evidence rows are append-only: only status and review columns change;
 * - every decision runs in one transaction that first locks the target row
 *   (always target, then evidence rows, so two reviewers never deadlock);
 * - `locationVersion` is the optimistic lock for pin changes and is never
 *   logged; status and provenance changes are logged with reason, approver
 *   and evidence (PlaceChange for places, AuditEvent for buildings and
 *   entrances);
 * - only an account holding `location.review` decides (a service-level
 *   check on top of the route's permission), so owners never reach it.
 */
@Injectable()
export class LocationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly changes: ChangesService,
    private readonly area: AreaService,
  ) {}

  // ----------------------------------------------------------------- submit

  async submitEvidence(
    input: SubmitEvidenceInput,
    actor: LocationActor | null,
  ): Promise<LocationEvidence> {
    const problem = submitProblem(
      input.source,
      input.kind,
      input.target.type,
      actor?.role ?? null,
    )
    if (problem) throw new ForbiddenException(problem)
    const proposed = this.validateProposal(input)
    const point = this.pointOf(input, proposed)
    if (POINT_KINDS.has(input.kind) && !point)
      throw bad('EVIDENCE_POINT_REQUIRED', `${input.kind} evidence needs a point`)

    return this.prisma.$transaction(async (tx) => {
      const locked = await this.lock(tx, input.target)
      let distance: number | null = null
      if (point) {
        const rows = await tx.$queryRaw<{ d: number }[]>(Prisma.sql`
          SELECT ST_Distance(geo, ST_SetSRID(ST_MakePoint(${point.lng}, ${point.lat}), 4326)::geography, false) AS d
          FROM ${Prisma.raw(TABLE[input.target.type])} WHERE id = ${input.target.id}`)
        distance = rows[0] ? roundM(Number(rows[0].d)) : null
      }
      const evidence = await tx.locationEvidence.create({
        data: {
          targetType: input.target.type,
          ...targetColumns(input.target),
          kind: input.kind,
          source: input.source,
          submittedById: actor?.sub ?? null,
          lat: input.lat ?? null,
          lng: input.lng ?? null,
          accuracyM: input.accuracyM ?? null,
          capturedAt: input.capturedAt ?? null,
          photoKey: input.photoKey ?? null,
          photoUrl: input.photoUrl ?? null,
          proposed: proposed ? (proposed as Prisma.InputJsonValue) : Prisma.DbNull,
          baseVersion: locked.locationVersion,
          checks: input.checks ?? Prisma.DbNull,
          distanceFromPinM: distance,
          correctionId: input.correctionId ?? null,
        },
      })

      // The dispute rule: a far-away door fix or owner pin against a VERIFIED pin.
      let next: LocationStatus | null = null
      let reason = 'evidence submitted'
      if (
        locked.locationStatus === LocationStatus.VERIFIED &&
        DISPUTING_KINDS.has(input.kind) &&
        distance !== null &&
        distance > DISPUTE_DISTANCE_M
      ) {
        next = LocationStatus.DISPUTED
        reason = `auto: evidence ${distance} m away`
      } else if (locked.locationStatus === LocationStatus.UNVERIFIED) {
        next = LocationStatus.PENDING
      }
      if (next) {
        await this.setStatus(
          tx,
          input.target,
          locked.locationStatus,
          next,
          { id: actor?.sub ?? null, role: actor?.role ?? null, source: ChangeSource.SYSTEM },
          { reason, evidenceId: evidence.id },
        )
      }
      return evidence
    })
  }

  private validateProposal(input: SubmitEvidenceInput): Record<string, unknown> | null {
    if ((input.lat == null) !== (input.lng == null))
      throw bad('INVALID_POINT', 'lat and lng go together')
    if (
      (input.lat != null && (input.lat < -90 || input.lat > 90)) ||
      (input.lng != null && (input.lng < -180 || input.lng > 180))
    )
      throw bad('INVALID_POINT', 'lat or lng out of range')
    if (input.proposed == null) return null
    const parsed = locationProposedSchema.safeParse(input.proposed)
    if (!parsed.success)
      throw bad('INVALID_PROPOSAL', parsed.error.issues.map((i) => i.message).join('; '))
    const allowed = FIELDS_BY_TARGET[input.target.type]
    const stray = Object.keys(parsed.data).filter((k) => !allowed.includes(k))
    if (stray.length > 0)
      throw bad(
        'PROPOSAL_FIELD_NOT_APPLICABLE',
        `A ${input.target.type} proposal cannot set ${stray.join(', ')}`,
      )
    return parsed.data
  }

  private pointOf(input: SubmitEvidenceInput, proposed: Record<string, unknown> | null) {
    if (input.lat != null && input.lng != null) return { lat: input.lat, lng: input.lng }
    if (typeof proposed?.lat === 'number' && typeof proposed?.lng === 'number')
      return { lat: proposed.lat, lng: proposed.lng }
    return null
  }

  // ----------------------------------------------------------------- decide

  private assertReviewer(reviewer: LocationActor) {
    if (!roleHas(reviewer.role, 'location.review'))
      throw new ForbiddenException('This account cannot review location evidence')
  }

  private async evidenceTarget(evidenceId: string): Promise<LocationTarget> {
    const ev = await this.prisma.locationEvidence.findUnique({
      where: { id: evidenceId },
      select: { targetType: true, placeId: true, buildingId: true, entranceId: true },
    })
    if (!ev) throw new NotFoundException(`Evidence ${evidenceId} not found`)
    return targetOfEvidence(ev)
  }

  async accept(evidenceId: string, opts: AcceptOptions, reviewer: LocationActor) {
    this.assertReviewer(reviewer)
    const target = await this.evidenceTarget(evidenceId)
    const actor: ChangeActor = {
      id: reviewer.sub,
      role: reviewer.role,
      source: ChangeSource.STAFF,
    }
    return this.prisma.$transaction(async (tx) => {
      const locked = await this.lock(tx, target)
      const decided = await tx.locationEvidence.updateMany({
        where: { id: evidenceId, status: EvidenceStatus.PENDING },
        data: {
          status: EvidenceStatus.ACCEPTED,
          reviewedById: reviewer.sub,
          reviewedAt: new Date(),
          decisionReason: opts.reason ?? null,
        },
      })
      if (decided.count === 0)
        throw conflict('EVIDENCE_ALREADY_DECIDED', 'This evidence was already decided')
      const ev = await tx.locationEvidence.findUniqueOrThrow({ where: { id: evidenceId } })
      const meta: ChangeMeta = {
        reason: opts.reason ?? null,
        approvedById: reviewer.sub,
        evidenceId,
      }
      const now = new Date()

      // Step 2: the proposal, against the locked row.
      let movedPin = false
      let applied: Record<string, unknown> = {}
      const proposal = opts.apply ? this.definedFields(target.type, ev) : {}
      const current = await this.load(tx, target)
      if (Object.keys(proposal).length > 0) {
        const plan = await this.plan(tx, target, current, proposal, ev)
        if (plan.changed) {
          applied = plan.data
          movedPin = plan.movedPin
        }
      }

      // Evidence about an old pin cannot change or vouch for a newer one:
      // a write or a verification needs the version it was sent against.
      if (
        (Object.keys(applied).length > 0 || opts.verify) &&
        locked.locationVersion !== ev.baseVersion
      )
        throw conflict(
          'STALE_EVIDENCE',
          'The location changed since this evidence was sent',
        )

      // Step 5 first (it decides step 4): a moved pin supersedes the other
      // pending point proposals for this target.
      if (movedPin) {
        const others = await tx.locationEvidence.findMany({
          where: { ...targetColumns(target), status: EvidenceStatus.PENDING, id: { not: evidenceId } },
        })
        const ids = others
          .filter((o) => effectiveProposal(o).lat !== undefined)
          .map((o) => o.id)
        if (ids.length > 0)
          await tx.locationEvidence.updateMany({
            where: { id: { in: ids }, status: EvidenceStatus.PENDING },
            data: {
              status: EvidenceStatus.SUPERSEDED,
              decisionReason: `superseded by ${evidenceId}`,
            },
          })
      }

      // Steps 3 and 4: trust state, set after the move data so a move plus
      // verify ends VERIFIED.
      let state: Record<string, unknown> = {}
      if (opts.verify) {
        state = {
          locationStatus: LocationStatus.VERIFIED,
          locationVerifiedAt: now,
          locationVerifiedById: reviewer.sub,
        }
      } else if (
        locked.locationStatus === LocationStatus.PENDING ||
        (movedPin && locked.locationStatus === LocationStatus.DISPUTED)
      ) {
        const stillPending = await tx.locationEvidence.count({
          where: { ...targetColumns(target), status: EvidenceStatus.PENDING },
        })
        if (stillPending === 0) state = { locationStatus: LocationStatus.UNVERIFIED }
      }
      const data = { ...applied, ...state }
      if (Object.keys(data).length > 0) {
        await this.write(tx, target, current, data, actor, meta)
      }
      const fresh = await this.load(tx, target)
      return {
        evidence: await tx.locationEvidence.findUniqueOrThrow({ where: { id: evidenceId } }),
        target: {
          type: target.type,
          id: target.id,
          locationStatus: fresh.locationStatus as LocationStatus,
          locationVersion: fresh.locationVersion as number,
        },
      }
    })
  }

  async reject(evidenceId: string, reason: string, reviewer: LocationActor) {
    this.assertReviewer(reviewer)
    const trimmed = reason?.trim()
    if (!trimmed || trimmed.length > 500)
      throw bad('REASON_REQUIRED', 'A reason of up to 500 characters is required')
    const target = await this.evidenceTarget(evidenceId)
    return this.prisma.$transaction(async (tx) => {
      const locked = await this.lock(tx, target)
      const decided = await tx.locationEvidence.updateMany({
        where: { id: evidenceId, status: EvidenceStatus.PENDING },
        data: {
          status: EvidenceStatus.REJECTED,
          reviewedById: reviewer.sub,
          reviewedAt: new Date(),
          decisionReason: trimmed,
        },
      })
      if (decided.count === 0)
        throw conflict('EVIDENCE_ALREADY_DECIDED', 'This evidence was already decided')
      if (locked.locationStatus === LocationStatus.PENDING) {
        const stillPending = await tx.locationEvidence.count({
          where: { ...targetColumns(target), status: EvidenceStatus.PENDING },
        })
        if (stillPending === 0)
          await this.setStatus(
            tx,
            target,
            LocationStatus.PENDING,
            LocationStatus.UNVERIFIED,
            { id: reviewer.sub, role: reviewer.role, source: ChangeSource.STAFF },
            { reason: trimmed, approvedById: reviewer.sub, evidenceId },
          )
      }
      return tx.locationEvidence.findUniqueOrThrow({ where: { id: evidenceId } })
    })
  }

  async markDisputed(target: LocationTarget, reason: string, reviewer: LocationActor) {
    this.assertReviewer(reviewer)
    const trimmed = this.requireReason(reason)
    return this.prisma.$transaction(async (tx) => {
      const locked = await this.lock(tx, target)
      if (locked.locationStatus === LocationStatus.DISPUTED)
        throw conflict('ALREADY_DISPUTED', 'This location is already disputed')
      await this.setStatus(
        tx,
        target,
        locked.locationStatus,
        LocationStatus.DISPUTED,
        { id: reviewer.sub, role: reviewer.role, source: ChangeSource.STAFF },
        { reason: trimmed, approvedById: reviewer.sub },
      )
      return { ...target, locationStatus: LocationStatus.DISPUTED }
    })
  }

  async resolveDispute(
    target: LocationTarget,
    opts: { reason: string; verify: boolean },
    reviewer: LocationActor,
  ) {
    this.assertReviewer(reviewer)
    const trimmed = this.requireReason(opts.reason)
    return this.prisma.$transaction(async (tx) => {
      const locked = await this.lock(tx, target)
      if (locked.locationStatus !== LocationStatus.DISPUTED)
        throw conflict('NOT_DISPUTED', 'This location is not disputed')
      const next = opts.verify ? LocationStatus.VERIFIED : LocationStatus.UNVERIFIED
      await this.setStatus(
        tx,
        target,
        LocationStatus.DISPUTED,
        next,
        { id: reviewer.sub, role: reviewer.role, source: ChangeSource.STAFF },
        { reason: trimmed, approvedById: reviewer.sub },
        opts.verify ? { at: new Date(), by: reviewer.sub } : undefined,
      )
      return { ...target, locationStatus: next }
    })
  }

  private requireReason(reason: string) {
    const trimmed = reason?.trim()
    if (!trimmed || trimmed.length > 500)
      throw bad('REASON_REQUIRED', 'A reason of up to 500 characters is required')
    return trimmed
  }

  // ---------------------------------------------------------------- helpers

  /** Locks the target row; 404 when it is gone. */
  private async lock(tx: Tx, target: LocationTarget) {
    const rows = await tx.$queryRaw<
      { locationStatus: LocationStatus; locationVersion: number }[]
    >(Prisma.sql`SELECT "locationStatus", "locationVersion" FROM ${Prisma.raw(TABLE[target.type])} WHERE id = ${target.id} FOR UPDATE`)
    if (!rows[0]) throw new NotFoundException(`${target.type} ${target.id} not found`)
    return rows[0]
  }

  private async load(tx: Tx, target: LocationTarget): Promise<Record<string, any>> {
    const row =
      target.type === 'PLACE'
        ? await tx.place.findUnique({ where: { id: target.id } })
        : target.type === 'BUILDING'
          ? await tx.building.findUnique({ where: { id: target.id } })
          : await tx.buildingEntrance.findUnique({ where: { id: target.id } })
    if (!row) throw new NotFoundException(`${target.type} ${target.id} not found`)
    return row as Record<string, any>
  }

  /** The proposal's fields for this target; fields it cannot take are a 400. */
  private definedFields(type: LocationTargetType, ev: LocationEvidence) {
    const proposal = effectiveProposal(ev)
    const allowed = FIELDS_BY_TARGET[type]
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(proposal)) {
      if (v === undefined) continue
      if (!allowed.includes(k))
        throw bad('PROPOSAL_FIELD_NOT_APPLICABLE', `A ${type} cannot take ${k}`)
      out[k] = v
    }
    return out
  }

  /**
   * What applying a proposal writes: the changed columns, plus the pin-move
   * columns (BL1.4 `pinMoveData`) when the point moved, a version bump
   * otherwise. `changed` is false when the target already says the same.
   */
  private async plan(
    tx: Tx,
    target: LocationTarget,
    current: Record<string, any>,
    proposal: Record<string, unknown>,
    ev: LocationEvidence,
  ) {
    const src = sourceForEvidence(ev.kind)
    const point = {
      lat: proposal.lat as number | undefined,
      lng: proposal.lng as number | undefined,
    }
    const movedPin = pointMoved(current as { lat: number; lng: number }, point)
    const LINKS = ['buildingId', 'floorId', 'unitId', 'entranceId'] as const
    const plain = Object.fromEntries(
      Object.entries(proposal).filter(([k]) => !(LINKS as readonly string[]).includes(k)),
    )
    let linkData: Record<string, unknown> = {}
    let linkedBuilding: { areaId: string } | null = null
    let areaData: { areaId?: string } = {}

    if (target.type === 'PLACE') {
      const touchesLinks = LINKS.some((k) => proposal[k] !== undefined)
      const links = touchesLinks
        ? await resolvePlaceLinks(tx as never, current as never, proposal as never)
        : null
      linkData = (links?.data ?? {}) as Record<string, unknown>
      if (movedPin) {
        const containing = await this.area.containing({
          lat: point.lat ?? current.lat,
          lng: point.lng ?? current.lng,
        })
        if (containing) areaData = { areaId: containing }
      }
      linkedBuilding =
        links?.building ??
        (!links && current.buildingId && (movedPin || areaData.areaId)
          ? await tx.building.findUnique({
              where: { id: current.buildingId },
              select: { areaId: true },
            })
          : null)
      assertBuildingArea(linkedBuilding, areaData.areaId ?? current.areaId)
    } else if (target.type === 'BUILDING' && movedPin) {
      const containing = await this.area.containing({
        lat: point.lat ?? current.lat,
        lng: point.lng ?? current.lng,
      })
      if (containing && containing !== current.areaId) {
        areaData = { areaId: containing }
        const linked = await tx.place.count({ where: { buildingId: target.id } })
        if (linked > 0)
          throw bad(
            'BUILDING_AREA_HAS_PLACES',
            'The new point is in another area but places are linked to this building',
          )
      }
    }

    const candidate = {
      ...plain,
      ...linkData,
      ...areaData,
    } as Record<string, unknown>
    const changed =
      movedPin ||
      diffFields(current, candidate).length > 0
    const data = {
      ...candidate,
      ...(movedPin
        ? pinMoveData(
            current as { locationStatus: LocationStatus },
            src,
            ev.accuracyM,
          )
        : { locationVersion: { increment: 1 } }),
    }
    return { changed, movedPin, data }
  }

  /** Writes `data` to the target and logs it (PlaceChange or AuditEvent). */
  private async write(
    tx: Tx,
    target: LocationTarget,
    before: Record<string, any>,
    data: Record<string, unknown>,
    actor: ChangeActor,
    meta: ChangeMeta,
  ) {
    if (target.type === 'PLACE') {
      await tx.place.update({ where: { id: target.id }, data: data as Prisma.PlaceUncheckedUpdateInput })
      await this.changes.record(tx, target.id, actor, diffFields(before, data), meta)
      return
    }
    const diff = diffFields(before, data)
    if (target.type === 'BUILDING')
      await tx.building.update({ where: { id: target.id }, data: data as Prisma.BuildingUncheckedUpdateInput })
    else
      await tx.buildingEntrance.update({ where: { id: target.id }, data: data as Prisma.BuildingEntranceUncheckedUpdateInput })
    await this.auditChange(tx, target, actor, diff, meta)
  }

  private async auditChange(
    tx: Tx,
    target: LocationTarget,
    actor: ChangeActor,
    diff: { field: string; oldValue: unknown; newValue: unknown }[],
    meta: ChangeMeta,
  ) {
    if (diff.length === 0) return
    await audit(
      tx,
      { id: actor.id, domain: actor.id ? 'platform' : 'system' },
      `${target.type === 'BUILDING' ? 'building' : 'building_entrance'}.location_changed`,
      { type: target.type === 'BUILDING' ? 'building' : 'building_entrance', id: target.id },
      {
        before: Object.fromEntries(diff.map((d) => [d.field, d.oldValue])),
        after: {
          ...Object.fromEntries(diff.map((d) => [d.field, d.newValue])),
          evidenceId: meta.evidenceId ?? null,
          approvedById: meta.approvedById ?? null,
        },
        reason: meta.reason ?? undefined,
      },
    )
  }

  /** A status-only change (no version bump), logged with its reason. */
  private async setStatus(
    tx: Tx,
    target: LocationTarget,
    from: LocationStatus,
    to: LocationStatus,
    actor: ChangeActor,
    meta: ChangeMeta,
    verified?: { at: Date; by: string },
  ) {
    const data: Record<string, unknown> = {
      locationStatus: to,
      ...(to === LocationStatus.VERIFIED && verified
        ? { locationVerifiedAt: verified.at, locationVerifiedById: verified.by }
        : to !== LocationStatus.VERIFIED && from === LocationStatus.VERIFIED
          ? { locationVerifiedAt: null, locationVerifiedById: null }
          : {}),
    }
    const before = await this.load(tx, target)
    await this.write(tx, target, before, data, actor, meta)
  }
}

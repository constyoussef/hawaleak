import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AttributeType, Prisma, type PlaceType } from '@prisma/client';
import { PrismaService } from '../../prisma.service';
import type { AttributeOption } from './attributes';
import type {
  AttributeOptionDto,
  CreateAttributeDto,
  CreateCategoryDto,
  UpdateAttributeDto,
  UpdateCategoryDto,
} from './dto/category.dto';

const withAttributes = {
  attributes: { orderBy: [{ sort: 'asc' as const }, { key: 'asc' as const }] },
} satisfies Prisma.CategoryInclude;

export type CategoryWithAttributes = Prisma.CategoryGetPayload<{ include: typeof withAttributes }>;

/** The category fields every place response carries (compat: alongside `type`). */
export const CATEGORY_PUBLIC_SELECT = {
  id: true,
  slug: true,
  nameAr: true,
  nameEn: true,
  pluralAr: true,
  pluralEn: true,
  icon: true,
  colorKey: true,
  supportsDoctors: true,
} as const satisfies Prisma.CategorySelect;

const CHOICE_TYPES: AttributeType[] = [AttributeType.CHOICE, AttributeType.MULTI_CHOICE];

/**
 * Categories as data (M1.2, ADR-026). Reads go through a short in-memory
 * cache (one API instance; writes clear it) because browse and search need
 * every category's keywords and definitions on each request.
 */
@Injectable()
export class CategoriesService {
  private static readonly CACHE_MS = 60_000;
  private cache: { at: number; rows: CategoryWithAttributes[] } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /** Every category with every definition (inactive included), sorted. */
  async all(): Promise<CategoryWithAttributes[]> {
    if (this.cache && Date.now() - this.cache.at < CategoriesService.CACHE_MS) return this.cache.rows;
    const rows = await this.prisma.category.findMany({
      include: withAttributes,
      orderBy: [{ sort: 'asc' }, { slug: 'asc' }],
    });
    this.cache = { at: Date.now(), rows };
    return rows;
  }

  private invalidate() {
    this.cache = null;
  }

  async byId(id: string) {
    const found = (await this.all()).find((c) => c.id === id);
    if (!found) throw new BadRequestException('Unknown category');
    return found;
  }

  async bySlug(slug: string) {
    return (await this.all()).find((c) => c.slug === slug) ?? null;
  }

  async byLegacyType(type: PlaceType) {
    return (await this.all()).find((c) => c.legacyType === type) ?? null;
  }

  /** GET /categories: active categories with their active definitions. */
  async listPublic() {
    return (await this.all())
      .filter((c) => c.active)
      .map(({ createdAt: _c, updatedAt: _u, active: _a, attributes, ...c }) => ({
        ...c,
        attributes: attributes
          .filter((a) => a.active)
          .map(({ id: _i, categoryId: _ci, createdAt: _ac, updatedAt: _au, active: _aa, ...a }) => a),
      }));
  }

  /** GET /categories/all (ADMIN): everything, with place counts. */
  async listAll() {
    const [rows, counts] = await Promise.all([
      this.prisma.category.findMany({ include: withAttributes, orderBy: [{ sort: 'asc' }, { slug: 'asc' }] }),
      this.prisma.place.groupBy({ by: ['categoryId'], _count: { _all: true } }),
    ]);
    const byCategory = new Map(counts.map((c) => [c.categoryId, c._count._all]));
    return rows.map((c) => ({ ...c, placeCount: byCategory.get(c.id) ?? 0 }));
  }

  async create(dto: CreateCategoryDto) {
    if (await this.prisma.category.findUnique({ where: { slug: dto.slug }, select: { id: true } })) {
      throw new ConflictException('A category with this slug already exists');
    }
    const created = await this.prisma.category.create({ data: dto, include: withAttributes });
    this.invalidate();
    return created;
  }

  async update(id: string, dto: UpdateCategoryDto) {
    await this.findCategory(id);
    const updated = await this.prisma.category.update({ where: { id }, data: dto, include: withAttributes });
    this.invalidate();
    return updated;
  }

  async addAttribute(categoryId: string, dto: CreateAttributeDto) {
    await this.findCategory(categoryId);
    const exists = await this.prisma.attributeDefinition.findUnique({
      where: { categoryId_key: { categoryId, key: dto.key } },
      select: { id: true },
    });
    if (exists) throw new ConflictException(`Attribute "${dto.key}" already exists in this category`);
    const options = checkOptions(dto.type, dto.options);
    const { options: _raw, ...fields } = dto;
    const created = await this.prisma.attributeDefinition.create({
      data: { ...fields, categoryId, options: options as unknown as Prisma.InputJsonValue },
    });
    this.invalidate();
    return created;
  }

  async updateAttribute(categoryId: string, attrId: string, dto: UpdateAttributeDto) {
    const def = await this.prisma.attributeDefinition.findFirst({ where: { id: attrId, categoryId } });
    if (!def) throw new NotFoundException('Attribute not found');
    const type = dto.type ?? def.type;
    if (dto.type && dto.type !== def.type && (await this.isUsed(categoryId, def.key))) {
      throw new ConflictException('This attribute already has values; its type can no longer change');
    }
    const options =
      dto.options !== undefined || type !== def.type
        ? checkOptions(type, dto.options ?? (def.options as unknown as AttributeOptionDto[]))
        : undefined;
    const { options: _raw, ...fields } = dto;
    const updated = await this.prisma.attributeDefinition.update({
      where: { id: attrId },
      data: { ...fields, ...(options && { options: options as unknown as Prisma.InputJsonValue }) },
    });
    this.invalidate();
    return updated;
  }

  /** True when any place in the category stores a value under `key`. */
  private async isUsed(categoryId: string, key: string) {
    const rows = await this.prisma.$queryRaw<{ n: number }[]>(Prisma.sql`
      SELECT 1 AS n FROM "Place" WHERE "categoryId" = ${categoryId} AND "attributes" ? ${key} LIMIT 1
    `);
    return rows.length > 0;
  }

  private async findCategory(id: string) {
    const found = await this.prisma.category.findUnique({ where: { id }, select: { id: true } });
    if (!found) throw new NotFoundException('Category not found');
    return found;
  }
}

/** Choice types need unique options; other types carry none. */
export function checkOptions(type: AttributeType, options: AttributeOptionDto[] | undefined): AttributeOption[] {
  if (!CHOICE_TYPES.includes(type)) return [];
  const list = (options ?? []).map((o) => ({
    value: o.value,
    labelAr: o.labelAr,
    labelEn: o.labelEn,
    keywords: o.keywords ?? [],
  }));
  if (list.length === 0) throw new BadRequestException('A choice attribute needs at least one option');
  const values = new Set(list.map((o) => o.value));
  if (values.size !== list.length) throw new BadRequestException('Option values must be unique');
  return list;
}

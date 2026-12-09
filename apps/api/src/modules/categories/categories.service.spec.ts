import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AttributeType } from '@prisma/client';
import { PrismaService } from '../../prisma.service';
import { CategoriesService, checkOptions } from './categories.service';
import { builtInCategories } from './testing';

const opt = (value: string) => ({ value, labelAr: value, labelEn: value });

describe('checkOptions', () => {
  it('returns no options for non-choice types', () => {
    expect(checkOptions(AttributeType.BOOL, [opt('a')])).toEqual([]);
  });

  it('requires at least one unique option for choice types', () => {
    expect(() => checkOptions(AttributeType.CHOICE, [])).toThrow(BadRequestException);
    expect(() => checkOptions(AttributeType.MULTI_CHOICE, [opt('a'), opt('a')])).toThrow(BadRequestException);
    expect(checkOptions(AttributeType.CHOICE, [opt('a')])).toEqual([{ ...opt('a'), keywords: [] }]);
  });
});

describe('CategoriesService', () => {
  let service: CategoriesService;
  const prisma = {
    $queryRaw: jest.fn(),
    category: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    attributeDefinition: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    place: { groupBy: jest.fn() },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [CategoriesService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(CategoriesService);
  });

  it('listPublic hides inactive categories and definitions, and internal columns', async () => {
    const rows = builtInCategories();
    rows[0].active = false;
    rows[1].attributes[0].active = false;
    prisma.category.findMany.mockResolvedValue(rows);
    const list = await service.listPublic();
    expect(list.map((c) => c.slug)).not.toContain(rows[0].slug);
    const second = list.find((c) => c.slug === rows[1].slug)!;
    expect(second.attributes.map((a) => a.key)).not.toContain(rows[1].attributes[0].key);
    expect(second).not.toHaveProperty('active');
    expect(second.attributes[0]).not.toHaveProperty('categoryId');
  });

  it('caches reads and clears the cache on writes', async () => {
    prisma.category.findMany.mockResolvedValue(builtInCategories());
    await service.all();
    await service.all();
    expect(prisma.category.findMany).toHaveBeenCalledTimes(1);
    prisma.category.findUnique.mockResolvedValue({ id: 'cat_cafe' });
    prisma.category.update.mockResolvedValue({});
    await service.update('cat_cafe', { nameAr: 'قهوة' });
    await service.all();
    expect(prisma.category.findMany).toHaveBeenCalledTimes(2);
  });

  it('create refuses a duplicate slug', async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 'x' });
    await expect(
      service.create({ slug: 'cafe', nameAr: 'a', nameEn: 'a', pluralAr: 'a', pluralEn: 'a', icon: 'cafe', colorKey: 'teal' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('addAttribute refuses a duplicate key', async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 'cat_cafe' });
    prisma.attributeDefinition.findUnique.mockResolvedValue({ id: 'a' });
    await expect(
      service.addAttribute('cat_cafe', { key: 'freeWifi', type: AttributeType.BOOL, labelAr: 'x', labelEn: 'x' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('updateAttribute refuses a type change once a place has a value', async () => {
    prisma.attributeDefinition.findFirst.mockResolvedValue({ id: 'a', key: 'k', type: AttributeType.TEXT, options: [] });
    prisma.$queryRaw.mockResolvedValue([{ n: 1 }]);
    await expect(service.updateAttribute('c', 'a', { type: AttributeType.NUMBER })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.attributeDefinition.update).not.toHaveBeenCalled();
  });

  it('updateAttribute allows a type change while unused, and checks the new options', async () => {
    prisma.attributeDefinition.findFirst.mockResolvedValue({ id: 'a', key: 'k', type: AttributeType.TEXT, options: [] });
    prisma.$queryRaw.mockResolvedValue([]);
    await expect(service.updateAttribute('c', 'a', { type: AttributeType.CHOICE })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    prisma.attributeDefinition.update.mockResolvedValue({});
    await service.updateAttribute('c', 'a', { type: AttributeType.CHOICE, options: [opt('x')] });
    expect(prisma.attributeDefinition.update).toHaveBeenCalledWith({
      where: { id: 'a' },
      data: { type: AttributeType.CHOICE, options: [{ ...opt('x'), keywords: [] }] },
    });
  });
});

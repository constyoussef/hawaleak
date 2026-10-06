import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  const prisma = {
    user: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(UsersService);
  });

  it('findAll never selects the password column and paginates', async () => {
    const res = await service.findAll(2, 10);
    const args = prisma.user.findMany.mock.calls[0][0];
    expect(args.select.password).toBeUndefined();
    expect(args).toMatchObject({ skip: 10, take: 10 });
    expect(res).toEqual({ data: [], total: 0, page: 2, pageSize: 10 });
  });

  it('createStaff rejects a duplicate email', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'existing' });
    await expect(
      service.createStaff({
        email: 'a@b.com',
        password: 'password123',
        role: UserRole.DATA_ENTRY,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('createStaff stores a bcrypt hash, lowercases email, hides password', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'u2' });

    await service.createStaff({
      email: 'Friend@Hawaleak.com',
      password: 'password123',
      role: UserRole.DATA_ENTRY,
    });

    const args = prisma.user.create.mock.calls[0][0];
    expect(args.data.email).toBe('friend@hawaleak.com');
    expect(args.data.role).toBe(UserRole.DATA_ENTRY);
    expect(args.data.password).not.toBe('password123');
    expect(await bcrypt.compare('password123', args.data.password)).toBe(true);
    expect(args.select.password).toBeUndefined();
  });
});

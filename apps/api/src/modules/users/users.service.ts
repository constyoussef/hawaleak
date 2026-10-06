import { ConflictException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma.service';
import { CreateStaffDto } from './dto/create-staff.dto';

/** Never select `password` — every query here goes through this shape. */
const PUBLIC_USER_FIELDS = {
  id: true,
  email: true,
  role: true,
  loyaltyPoints: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(page = 1, pageSize = 20) {
    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        select: PUBLIC_USER_FIELDS,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count(),
    ]);
    return { data, total, page, pageSize };
  }

  async createStaff(dto: CreateStaffDto) {
    const email = dto.email.toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email already in use');

    const user = await this.prisma.user.create({
      data: {
        email,
        password: await bcrypt.hash(dto.password, 12),
        role: dto.role,
      },
      select: PUBLIC_USER_FIELDS,
    });
    return { data: user };
  }
}

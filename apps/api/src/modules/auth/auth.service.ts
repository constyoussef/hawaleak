import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma.service';
import { LoginDto } from './dto/login.dto';
import { JwtPayload } from './jwt-payload';
import { STAFF_ROLES } from './roles.decorator';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  /** Staff-only login for the admin panel. Mobile user auth is not wired yet. */
  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    // Same error for unknown email and wrong password — don't leak which.
    if (!user || !(await bcrypt.compare(dto.password, user.password))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (!STAFF_ROLES.includes(user.role)) {
      throw new ForbiddenException('Not allowed to access the admin panel');
    }

    const payload: JwtPayload = {
      sub: user.id,
      role: user.role,
      email: user.email,
    };
    return {
      data: {
        accessToken: await this.jwt.signAsync(payload),
        user: { id: user.id, email: user.email, role: user.role },
      },
    };
  }
}

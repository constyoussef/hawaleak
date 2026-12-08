import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { PlacesModule } from './modules/places/places.module';
import { CrowdModule } from './modules/crowd/crowd.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { AreaModule } from './modules/area/area.module';
import { HealthModule } from './modules/health/health.module';
import { DoctorsModule } from './modules/doctors/doctors.module';
import { ClaimsModule } from './modules/claims/claims.module';
import { OwnerModule } from './modules/owner/owner.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    // Registered globally but NOT applied as a global guard: only the auth routes opt in.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    PrismaModule,
    AuthModule,
    UsersModule,
    PlacesModule,
    AreaModule,
    CrowdModule,
    UploadsModule,
    HealthModule,
    DoctorsModule,
    ClaimsModule,
    OwnerModule,
  ],
})
export class AppModule {}

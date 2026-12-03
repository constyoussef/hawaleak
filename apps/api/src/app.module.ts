import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { PlacesModule } from './modules/places/places.module';
import { CrowdModule } from './modules/crowd/crowd.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { AreaModule } from './modules/area/area.module';
import { HealthModule } from './modules/health/health.module';
import { DoctorsModule } from './modules/doctors/doctors.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    PlacesModule,
    AreaModule,
    CrowdModule,
    UploadsModule,
    HealthModule,
    DoctorsModule,
  ],
})
export class AppModule {}

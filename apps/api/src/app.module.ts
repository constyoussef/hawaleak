import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { LocationModule } from './modules/location/location.module';
import { BuildingsModule } from './modules/buildings/buildings.module';
import { PlacesModule } from './modules/places/places.module';
import { CrowdModule } from './modules/crowd/crowd.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { AreaModule } from './modules/area/area.module';
import { HealthModule } from './modules/health/health.module';
import { DoctorsModule } from './modules/doctors/doctors.module';
import { ClaimsModule } from './modules/claims/claims.module';
import { OwnerModule } from './modules/owner/owner.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { ChangesModule } from './modules/changes/changes.module';
import { BusinessModule } from './modules/business/business.module';
import { UsageModule } from './modules/usage/usage.module';
import { TargetsModule } from './modules/targets/targets.module';
import { PlanModule } from './modules/plan/plan.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { TransfersModule } from './modules/transfers/transfers.module';
import { RidersModule } from './modules/riders/riders.module';
import { PushModule } from './modules/push/push.module';
import { AiModule } from './modules/ai/ai.module';
import { AppVersionMiddleware } from './common/app-version.middleware';

@Module({
  imports: [
    SentryModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    // Registered globally but NOT applied as a global guard: only the auth routes opt in.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    PrismaModule,
    AuthModule,
    UsersModule,
    PlacesModule,
    BuildingsModule,
    LocationModule,
    AreaModule,
    CrowdModule,
    UploadsModule,
    HealthModule,
    DoctorsModule,
    ClaimsModule,
    OwnerModule,
    ChangesModule,
    CategoriesModule,
    BusinessModule,
    TransfersModule,
    RidersModule,
    AiModule,
    PushModule,
    UsageModule,
    TargetsModule,
    PlanModule,
    JobsModule,
  ],
  // Reports unexpected errors (not 4xx HttpExceptions) to Sentry, then
  // answers exactly as Nest's default filter would.
  providers: [{ provide: APP_FILTER, useClass: SentryGlobalFilter }],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Minimum-version gate (M1.1): exempts /health and header-less requests itself.
    consumer.apply(AppVersionMiddleware).forRoutes('*');
  }
}

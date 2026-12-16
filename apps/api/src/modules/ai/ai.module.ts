import { Module, type OnModuleInit } from '@nestjs/common'
import { AiAssertionService } from './ai-assertion.service'
import { AiAudienceGuard } from './ai-audience.guard'
import { AiAvailabilityInterceptor } from './ai-availability.interceptor'
import { aiEnabled, AiEnabledGuard } from './ai-enabled.guard'
import { requireSecret } from './ai-config'
import { AiRequestLogInterceptor } from './ai-request-log.interceptor'
import { AiRunsController } from './ai-runs.controller'
import { AiServiceClient } from './ai-service.client'
import { AiUserThrottlerGuard } from './ai-throttler.guard'
import { AiController } from './ai.controller'
import { AiToolsController } from './internal/ai-tools.controller'
import { InternalAiGuard } from './internal/internal-ai.guard'
import { AiToolTokenService } from './internal/tool-token'

/**
 * Hawaleak AI gateway (docs/architecture/hawaleak-ai). Deliberately no
 * `JwtModule` with a default secret: both AI tokens pass an explicit secret.
 * Imports nothing from the core, and the core imports nothing from here
 * except the flag reader used by `/health`.
 */
@Module({
  controllers: [AiController, AiRunsController, AiToolsController],
  providers: [
    AiAssertionService,
    AiToolTokenService,
    AiServiceClient,
    AiEnabledGuard,
    AiAudienceGuard,
    AiUserThrottlerGuard,
    InternalAiGuard,
    AiAvailabilityInterceptor,
    AiRequestLogInterceptor,
  ],
  exports: [AiAssertionService, AiToolTokenService, AiServiceClient],
})
export class AiModule implements OnModuleInit {
  /** With `AI=on` the two secrets must be set, long enough and different. The AI service being down never fails startup. */
  onModuleInit() {
    if (!aiEnabled()) return
    const a = requireSecret('AI_SERVICE_SECRET')
    const b = requireSecret('AI_TOOLS_SECRET')
    if (a === b)
      throw new Error(
        'AI_SERVICE_SECRET and AI_TOOLS_SECRET must be different values',
      )
  }
}

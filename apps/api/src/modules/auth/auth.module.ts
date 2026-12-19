import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AiModule } from '../ai/ai.module';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { EmailAuthController } from './email/email-auth.controller';
import { EmailAuthService } from './email/email-auth.service';
import { emailSenderProvider } from './email/email-sender.provider';
import { OAuthAuthService } from './oauth/oauth-auth.service';
import { OAuthController } from './oauth/oauth.controller';
import { oauthProviders } from './oauth/oauth.providers';
import { JwtStrategy } from './jwt.strategy';
import { MfaController } from './mfa/mfa.controller';
import { MfaService } from './mfa/mfa.service';
import { SessionsService } from './sessions.service';

@Module({
  imports: [
    AiModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: config.get('JWT_EXPIRES_IN', '7d'),
        },
      }),
    }),
  ],
  controllers: [AuthController, EmailAuthController, OAuthController, AccountController, MfaController],
  providers: [AuthService, AccountService, SessionsService, MfaService, JwtStrategy, EmailAuthService, emailSenderProvider, OAuthAuthService, ...oauthProviders],
  exports: [AuthService, SessionsService, AccountService],
})
export class AuthModule {}

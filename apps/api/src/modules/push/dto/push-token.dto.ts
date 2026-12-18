import { IsIn, IsString, Matches, MaxLength } from 'class-validator'

/** `ExponentPushToken[xxxx]` (or the older `ExpoPushToken[xxxx]`). */
export const EXPO_TOKEN_RE = /^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]{8,200}\]$/

/** PUT /me/push-token */
export class RegisterPushTokenDto {
  @IsString()
  @Matches(EXPO_TOKEN_RE, { message: 'token must be an Expo push token' })
  token!: string

  @IsIn(['ios', 'android'])
  platform!: 'ios' | 'android'

  /** A language tag such as `ar`, `ar-EG` or `en`; stored as `ar` or `en`. */
  @IsString()
  @MaxLength(16)
  @Matches(/^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,8})*$/, { message: 'locale must be a language tag' })
  locale!: string
}

/** DELETE /me/push-token */
export class RemovePushTokenDto {
  @IsString()
  @Matches(EXPO_TOKEN_RE, { message: 'token must be an Expo push token' })
  token!: string
}

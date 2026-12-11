import { PickType } from '@nestjs/mapped-types';
import { ClaimDto } from './claim.dto';

/**
 * POST /auth/owner/signup (P2.8): the same phone and password rules as a
 * claim card redemption, without the card. A code step (SMS) can be added
 * here later without changing the screens.
 */
export class OwnerSignupDto extends PickType(ClaimDto, ['phone', 'password'] as const) {}

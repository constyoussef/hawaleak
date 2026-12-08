import { BadRequestException } from '@nestjs/common';

const ARABIC_INDIC_ZERO = 0x0660;
const EXT_ARABIC_INDIC_ZERO = 0x06f0;

/**
 * Canonical Egyptian mobile number: `+20` + 10 digits starting with 1 (second
 * digit 0/1/2/5). Accepts `010…`, `+2010…`, `002010…`, `2010…`, spaces/dashes
 * and Arabic-Indic digits. Throws 400 for anything else.
 */
export function normalizePhone(input: string): string {
  const latin = (input ?? '').replace(/[٠-٩۰-۹]/g, (c) => {
    const code = c.charCodeAt(0);
    return String(code >= EXT_ARABIC_INDIC_ZERO ? code - EXT_ARABIC_INDIC_ZERO : code - ARABIC_INDIC_ZERO);
  });
  const cleaned = latin.replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(cleaned)) throw new BadRequestException('Invalid phone number');

  let national: string | null = null;
  if (cleaned.startsWith('+')) {
    const rest = cleaned.slice(1);
    if (rest.startsWith('20')) national = rest.slice(2);
  } else if (cleaned.startsWith('0020')) {
    national = cleaned.slice(4);
  } else if (cleaned.startsWith('20') && cleaned.length === 12) {
    national = cleaned.slice(2);
  } else if (cleaned.startsWith('0')) {
    national = cleaned.slice(1);
  }
  if (national === null || !/^1[0125]\d{8}$/.test(national)) {
    throw new BadRequestException('Invalid phone number');
  }
  return `+20${national}`;
}

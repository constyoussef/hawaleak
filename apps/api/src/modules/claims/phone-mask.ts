/**
 * Masks a canonical Egyptian phone for admin display: keeps the country code,
 * the first two national digits and the last three, bullets for the rest
 * (`+201012345678` -> `+20 10•••••678`). Never returns the full number.
 */
export function maskPhone(phone: string | null | undefined): string {
  const match = /^\+20(\d{10})$/.exec(phone ?? '');
  if (!match) return '•••';
  const national = match[1];
  return `+20 ${national.slice(0, 2)}${'•'.repeat(national.length - 5)}${national.slice(-3)}`;
}

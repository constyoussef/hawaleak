import { join } from 'node:path'
import {
  loadOrUpdateAllowlist,
  ratchetProblems,
  scanArabic,
  scanPhysicalDirection,
} from '@hawaleak/i18n/guards'

/**
 * ADR-061 guards, both ratchets (they may only shrink):
 *  1. No new hardcoded Arabic outside `src/i18n/**` (user-facing text lives in catalogues).
 *  2. No physical left/right style props (marginLeft, textAlign: 'right', ...);
 *     use marginStart/End, paddingStart/End, start/end, alignSelf: 'flex-start'.
 * After migrating a file, lower its entry: `UPDATE_I18N_ALLOWLIST=1 pnpm test i18nGuards`.
 */
const root = join(__dirname, '..')

describe('i18n guards', () => {
  it('has no new hardcoded Arabic (allow-list only shrinks)', () => {
    const current = scanArabic({ root })
    const allowed = loadOrUpdateAllowlist(join(__dirname, 'i18n-arabic-allowlist.json'), current)
    expect(ratchetProblems(current, allowed, 'hardcoded Arabic lines')).toEqual([])
  })

  it('has no new physical left/right style props (allow-list only shrinks)', () => {
    const current = scanPhysicalDirection({ root })
    const allowed = loadOrUpdateAllowlist(join(__dirname, 'i18n-direction-allowlist.json'), current)
    expect(ratchetProblems(current, allowed, 'physical direction props')).toEqual([])
  })
})

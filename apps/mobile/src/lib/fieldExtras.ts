/**
 * Optional text fields of the field-tool payload. `offerings` is sent
 * whenever the form has it, trimmed and possibly empty, so clearing it in
 * edit mode clears it on the server; drafts from before the field existed
 * (undefined) don't send it. `menuUrl` only when there is one.
 */
export function fieldExtras(draft: { offerings?: string }, menuUrl?: string) {
  return {
    ...(typeof draft.offerings === 'string' && { offerings: draft.offerings.trim() }),
    ...(menuUrl && { menuUrl }),
  }
}

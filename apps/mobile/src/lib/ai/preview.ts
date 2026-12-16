/**
 * One switch for every AI entry point (search card, home card, /ai route).
 * Later it becomes the `/health` `ai` flag plus sign-in (ADR-074). Every entry
 * point renders only when this is true, so production is unchanged.
 */
export const AI_PREVIEW = __DEV__

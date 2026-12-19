/**
 * The languages this deployment can have translation rows for.
 *
 * The same 25 as `SUPPORTED_LANGUAGES` in the frontend's `lib/i18n.ts` and as
 * `LANGUAGES` in `lib/ai/index.ts`. Kept free of Next.js imports so the services
 * that write translation rows can validate a code against it without pulling the
 * HTTP layer in (#627).
 */
export const SUPPORTED_LANGUAGES = new Set([
  'bg', 'cs', 'da', 'de', 'el', 'en', 'es', 'et', 'fi', 'fr', 'ga', 'hr', 'hu',
  'it', 'lt', 'lv', 'mt', 'nl', 'pl', 'pt', 'ro', 'ru', 'sk', 'sl', 'sv',
])

/** True for a language code that can actually have a translation row. */
export const isSupportedLanguage = (code: string): boolean => SUPPORTED_LANGUAGES.has(code)

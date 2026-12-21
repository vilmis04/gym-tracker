# lib

- `http/` — `requestJson()`: calls an `/actions/…` endpoint and parses the `{ ok, data | error }` answer with a zod schema
- `result.ts`, `errors.ts` — `Result<T>`, `ErrorCode` and their message keys
- `inertia/` — types of Inertia's shared props (user, locale, flash, broadcasting)
- `realtime/` — `getEcho()`: one Laravel Echo client on Reverb from the shared broadcasting props
- `auth/` — sign-in paths, `signOut()`
- `profiles/` — `savePreferences()` and its schema
- `i18n/` — locales, messages, localized URLs, time zone, and `format/` (`useFormat()` presets: weight, date, relative time, duration)
- `navigation/` — `usePathname()` without the locale
- `sentry/` — Sentry options and PII scrubbing
- `tags/` — `autoTag()` and its rule dictionary `rules.ts`, the `TagSlug` / `TagSource` enums, `tagSlugSchema`, and the form helpers `applyTagSuggestions()` / `addTag()` / `removeTag()`
- `utils/` — `cn()`, `createThrottle()`, `normalizeSearchText()`, `triggerHapticFeedback()` (a short `navigator.vibrate` where supported)

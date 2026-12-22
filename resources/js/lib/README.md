# lib

- `http/` — `requestJson()`: calls an `/actions/…` endpoint and parses the `{ ok, data | error }` answer with a zod schema
- `result.ts`, `errors.ts` — `Result<T>`, `ErrorCode` and their message keys
- `inertia/` — types of Inertia's shared props (user, locale, flash, broadcasting) and `reloadInBackground()`: a reload the user didn't ask for, which ignores a lost connection; `keepHeadCurrent()`: the title and head tags after visits that replace the page
- `lazy/` — `createLazyModule()` with `useLazyModule()` / `useModuleOnceOpened()`: chunks that load once the page rests or when first needed (docs/performance.md); `runWhenIdle()`
- `realtime/` — `subscribeToEcho()`: the one Laravel Echo client on Reverb, from the shared broadcasting props, loaded after the page
- `auth/` — sign-in paths, `signOut()`
- `profiles/` — `savePreferences()` and its schema
- `i18n/` — locales, messages (`loadMessages()` / `getMessages()`: the page's language only), localized URLs, time zone, and `format/` (`useFormat()` presets: weight, signed changes, date, chart dates, relative time, duration)
- `metrics/` — the metric definitions (E08-T08, E09-T01), mirrored in SQL (`estimated_one_rep_max`, `actions/session_metrics.go`) and checked against the same cases (`tests/fixtures/metrics/`): `estimateOneRepMaxHundredths()` (Epley), `findPersonalBest()` (the bests of `actions.PersonalBest`), `findPersonalRecords()` (which sets of a session are records), `summarizeSets()` (a session's top set, volume, reps, …) and `findSessionRecords()` (which earlier bests a session beat)
- `navigation/` — `usePathname()` without the locale
- `sentry/` — `reportError()`, `reportMessage()`, early errors kept until Sentry has loaded; its options and PII scrubbing
- `tags/` — `autoTag()` and its rule dictionary `rules.ts`, the `TagSlug` / `TagSource` enums, `tagSlugSchema`, and the form helpers `applyTagSuggestions()` / `addTag()` / `removeTag()`
- `utils/` — `cn()`, `createThrottle()`, `normalizeSearchText()`, `triggerHapticFeedback()` (a short `navigator.vibrate` where supported)
- `web-app/` — the installed app (E10-T06): `registerServiceWorker()`, and `watchForInstallPrompt()`, which keeps Chromium's install offer until the install hint uses it

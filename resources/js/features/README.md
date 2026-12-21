# Features

One folder per feature (`buddies`, `sessions`, `home`, `exercises`, `logging`, `progress`, `settings`, `landing`, `developer-tools`), each with `components/` for UI used only by that feature and its client logic next to them.

- `buddies/` — `actions.ts` (send, accept, decline, cancel, remove, regenerate the invite code: `requestJson()` calls to `/actions/buddies/…`), `search-users.ts`, `schemas.ts` (zod for the server's answers), `buddy-notifications.ts` (which broadcast shows which toast), `invite-link.ts`, `sort-buddies.ts`, and `components/` (Buddies page, Add-buddy sheet with search and invite QR code, invite page card, `BuddyNotifications` for live updates over Echo).
- `exercises/` — the catalog (exercises and machines): `search-exercises.ts` (`searchExercises()`, `fetchExerciseSuggestions()`), `search-machines.ts` (`searchMachines()`, `fetchMachineSuggestions()`), `machine-actions.ts` (`createMachine()`, `renameMachine()`), `exercise-actions.ts` (`createExercise()`, `updateExercise()`, `deleteExercise()`, `fetchExercise()`, `fetchTagOptions()`), `library-url.ts` (the library's URL for its filters), `find-duplicate-exercise.ts`, `catalog-query.ts` (shared query string and minimum query length), `schemas.ts` (zod for the server's rows, the machine name and the exercise form), and `components/` (`ExercisePicker`, `AddExercise` (picker + create form), `ExerciseForm`, `ExerciseScreen`, `ExerciseDetails`, `ExerciseDialog`, `TagPicker`, `MachinePicker`, `RenameMachineDialog`, the library page's `ExerciseLibrary` (search, `LibraryFilterBar`, `MachineFilterPicker`, `LibraryExerciseList`, `useLibraryVisit`) and the exercise page's `ExerciseDetailContent` with `DeleteExerciseDialog`, `useCatalogSuggestions`, `useDuplicateExercise`, `useTagOptions`).
- `home/` — Home's new-user steps (`OnboardingSteps`, `home.types.ts`); Home's session sections live in `sessions/components/` (`ActiveSessionCard`, `UpNextSection`, `PendingSessionInvitationsLink`).
- `landing/` — landing page sections and the Open Graph card rendered by `/dev/og-image/{locale}` (`npm run og:images`).
- `settings/` — the settings page's sections.
- `developer-tools/` — the `/dev/tokens`, `/dev/ui` and `/dev/format` previews.

Server-side rules for these features are in the Go `actions/` package; see [docs/architecture.md](../../../docs/architecture.md).

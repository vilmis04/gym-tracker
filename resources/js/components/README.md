# Components

- `ui/` — the design-system components: shadcn/ui-style wrappers around Radix primitives plus our own composites (Button, Input, FormField, Card, SegmentedControl, Toast, Combobox, NumberStepper, …). One file per component, its types in `*.types.ts`, tests next to it. Preview: `/dev/ui`. See docs/design-system.md → Core components.
- `common/` — app-level shared components:
  - `app-shell/` — the signed-in frame: `AppShell`, `BottomNav` / `SidebarNav`, `AccountMenu`, `NAV_ITEMS`
  - `auth/` — `useAccount()` (the signed-in user from Inertia's shared props), `GoogleSignInButton`
  - `language/` — `LanguageSwitcher`, `useLocaleSwitch()`
  - `page/` — `PageHeader`
  - `preferences/` — saving language and theme (`preference-saving.ts`), `PreferenceSaveToast`, `ApplySavedPreferences` (applies the `signedIn` flash after a sign-in)
  - `theme/` — light / dark / system: `ThemeProvider`, `ThemeToggle`, `useThemePreference()`
  - `time-zone/` — `TimeZoneCookieWriter` (writes the browser's zone to the `TIME_ZONE` cookie)

Feature-specific components live in `resources/js/features/<feature>/components/`.

Style with design-token utilities only (`bg-surface`, `text-muted-foreground`, …); raw colors fail CI (`npm run check:colors`). `components.json` is set up for `npx shadcn@latest add <component>`; replace palette classes in added components with tokens.

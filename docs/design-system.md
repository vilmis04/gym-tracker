# Design System

Visual reference: [UI mock-ups](ui-mockups.md) ([design canvas](https://claude.ai/artifact/FsPAXBmTkAVZ3SPNsBWqNS#page-dcb81aee8d83)), every screen in light and dark.

## Principles

- **Clean and minimal**: one primary action per screen, generous whitespace, no decorative noise. Secondary details and actions go behind a "⋯" menu or a collapsed row.
- **Earth tones and soft pastels**: muted, warm, natural. Nothing neon, saturated or flashy.
- **Calm feedback**: success and errors use muted sage and terracotta, never bright green or red.
- **Mobile-first**: thumb-reachable primary actions, 44 × 44 px min touch targets.
- **Accessible**: WCAG AA contrast (4.5:1 body text, 3:1 large text and UI) in both themes.

## Color tokens

Defined as CSS variables (HSL) in `resources/css/app.css` and mapped into Tailwind. Components use **semantic tokens only**: `npm run check:colors` (CI) fails on any hex/`rgb()`/`hsl()`/… literal in `resources/` outside `resources/css/app.css`.

### Base palette

| Name | Hex | Use |
|---|---|---|
| Sand 50 | `#FAF7F2` | Light background |
| Sand 100 | `#F2ECE2` | Light surface / cards |
| Sand 200 | `#E6DCCB` | Borders, dividers (light) |
| Clay 400 | `#C7A98B` | Secondary accents |
| Terracotta 400 | `#C8876B` | Destructive / error accent |
| Sage 300 | `#B7C4A8` | Success surface |
| Sage 500 | `#7E9171` | Primary (light theme) |
| Olive 700 | `#4F5B43` | Primary hover / pressed |
| Moss 600 | `#5F6F55` | Focus ring |
| Dusty Blue 300 | `#A9B8C2` | Info, chart series 2 |
| Mauve 300 | `#C4AFB4` | Chart series 3 |
| Ochre 300 | `#D9BE85` | Warning, chart series 4 |
| Bark 900 | `#2E2A25` | Light theme text |
| Bark 700 | `#5A524A` | Light theme muted text |
| Charcoal 950 | `#1C1A17` | Dark background |
| Charcoal 900 | `#26231F` | Dark surface / cards |
| Charcoal 800 | `#36322C` | Dark borders |
| Linen 100 | `#EDE6DA` | Dark theme text |
| Linen 300 | `#BDB4A6` | Dark theme muted text |

### Semantic tokens

The table below is the source the tokens were derived from; the **final values** (after the contrast check) are in the next section.

| Token | Light | Dark |
|---|---|---|
| `--background` | Sand 50 | Charcoal 950 |
| `--surface` | Sand 100 | Charcoal 900 |
| `--border` | Sand 200 | Charcoal 800 |
| `--foreground` | Bark 900 | Linen 100 |
| `--muted-foreground` | Bark 700 | Linen 300 |
| `--primary` | Sage 500, darkened to `#5E7152` for AA contrast with light text | Sage 300 |
| `--primary-foreground` | Sand 50 | Charcoal 950 |
| `--secondary` | Clay 400 (15% tint) | Clay 400 (20% tint) |
| `--accent` | Dusty Blue 300 (20% tint) | Dusty Blue 300 (15% tint) |
| `--success` | Sage 300 | Sage 500 |
| `--warning` | Ochre 300 | Ochre 300 (darkened) |
| `--warning-soft` | Ochre tint (PR badge, E08-T08) | Ochre tint (dark) |
| `--destructive` | Terracotta 400 | Terracotta 400 (softened) |
| `--ring` | Moss 600 | Sage 300 |
| `--chart-1..5` | Sage 500, Dusty Blue 300, Mauve 300, Ochre 300, Clay 400 | lighter variants of the same |
| `--heatmap-1..4` | Sage to Moss, darker with volume (E09-T05) | the same hues, lighter with volume |

### Final token values (E02-T01)

Defined once in [`resources/css/app.css`](../resources/css/app.css) as complete `hsl()` values under `:root` (light) and `.dark` (dark), and mapped to Tailwind utilities with `@theme inline` (`bg-<token>`, `text-<token>`, `border-<token>`, `ring-<token>`, `fill-<token>`, `stroke-<token>`, with opacity modifiers such as `bg-primary/80`). Tailwind's default palette (`red-500`, `gray-*`, `white`, `black`, …) is removed, so only tokens exist; `transparent` and `current` still work. Hex values are what the HSL values round to on screen.

`npm run check:contrast` reads these values from `app.css` and checks the key pairs in both themes (text ≥ 4.5:1, which also covers large text; control borders, focus ring and chart series ≥ 3:1). Values that failed AA were changed in **lightness only** (same hue and saturation); they are marked *adjusted*.

| Token (utility) | Light | Dark | Notes |
|---|---|---|---|
| `--background` (`bg-background`) | `hsl(37.5 44.4% 96.5%)` `#FAF7F2` Sand 50 | `hsl(36 9.8% 10%)` `#1C1A17` Charcoal 950 | |
| `--foreground` (`text-foreground`) | `hsl(33.3 10.8% 16.3%)` `#2E2A25` Bark 900 | `hsl(37.9 34.5% 89.2%)` `#EDE6DA` Linen 100 | 13.3:1 / 14.0:1 |
| `--surface` (`bg-surface`) | `hsl(37.5 38.1% 91.8%)` `#F2ECE2` Sand 100 | `hsl(34.3 10.1% 13.5%)` `#26231F` Charcoal 900 | cards, inputs, steppers |
| `--card` / `--card-foreground` | = surface / foreground | = surface / foreground | aliases for shadcn/ui |
| `--popover` / `--popover-foreground` | = background / foreground | = surface / foreground | dark popovers sit on surface (shadows don't read on dark) |
| `--muted` / `--muted-foreground` | = surface / `hsl(30 9.8% 32.2%)` `#5A524A` Bark 700 | = surface / `hsl(36.5 14.8% 69.6%)` `#BDB4A6` Linen 300 | secondary text and icons, 7.2:1 / 8.5:1 |
| `--border` (`border-border`, the default border color) | `hsl(37.8 35.1% 84.9%)` `#E6DCCB` Sand 200 | `hsl(32.7 10.5% 20.6%)` `#3A352F` | decorative dividers only (see below); dark value from the mock-ups |
| `--input` (`border-input`) | `hsl(30 9.8% 50%)` `#8C8073` | `hsl(36 10.2% 43%)` `#797062` | **new**: borders that identify a control, ≥ 3:1 |
| `--ring` (`ring-ring`) | `hsl(96.9 13.3% 38.4%)` `#5F6F55` Moss 600 | `hsl(87.9 19.2% 71.4%)` `#B7C4A8` Sage 300 | focus ring |
| `--primary` / `--primary-foreground` | `hsl(96.8 15.9% 38.2%)` `#5E7152` / Sand 50 | `hsl(87.9 19.2% 71.4%)` `#B7C4A8` Sage 300 / Charcoal 950 | also used as text (active nav label): 5.0:1 / 9.5:1 |
| `--primary-hover` | `hsl(96.8 15.9% 33%)` `#516247` | `hsl(87.9 19.2% 77%)` `#C5D0B9` | **new** (E10-T02): the primary button under the pointer; further from the label's color, where fading the fill was 4.07:1 |
| `--primary-soft` (`bg-primary-soft`) | `hsl(87.7 22.8% 91.8%)` `#EAEFE5` | `hsl(90 12.8% 18.4%)` `#2F3529` | **new**, from the mock-ups (active session card, selected chips); light *adjusted* from `#E3E9DC` so primary text on it is 4.5:1 |
| `--secondary` / `--secondary-foreground` | `hsl(32 36.6% 92%)` `#F2EBE3` (Clay 400 15% over Sand 50) / foreground | `hsl(33.8 14.8% 21.2%)` `#3E372E` (Clay 400 20% over Charcoal 950) / foreground | |
| `--accent` / `--accent-foreground` | `hsl(60 4.5% 91.4%)` `#EAEAE8` (Dusty Blue 300 20% over Sand 50) / foreground | `hsl(120 1% 19.4%)` `#313231` (15% over Charcoal 950) / foreground | the tint reads almost neutral grey |
| `--success` / `--success-foreground` | `hsl(87.9 19.2% 71.4%)` `#B7C4A8` Sage 300 / foreground | `hsl(95.6 12.7% 50.6%)` `#7E9171` Sage 500 / background | fills with their foreground text, not text colors |
| `--warning` / `--warning-foreground` | `hsl(40.7 52.5% 68.6%)` `#D9BE85` Ochre 300 / foreground | `hsl(40.7 52.5% 52%)` `#C59C44` Ochre darkened / background | fills, not text colors |
| `--warning-soft` / `--warning-soft-foreground` | `hsl(42.4 60.7% 89%)` `#F4EAD2` / `hsl(40.8 54.9% 27.8%)` `#6E5520` | `hsl(40 26.1% 18%)` `#3A3222` / `hsl(41.9 58.9% 72.4%)` `#E2C98F` | **new** (E08-T08), the Session mock-up's `--ochre-soft` / `--ochre-fg`: the muted PR badge (`Badge variant="warning-soft"`), 5.9:1 / 7.8:1 |
| `--destructive` / `--destructive-foreground` | `hsl(18.1 45.8% 42%)` `#9C583A` / Sand 50 | `hsl(18.1 45.8% 68%)` `#D39F88` / Charcoal 950 | light *adjusted*: Terracotta 400 (`#C8876B`) is 2.8:1 on Sand 50, too low for error text and button labels; dark is Terracotta lightened ("softened") |
| `--destructive-hover` | `hsl(18.1 45.8% 37%)` `#8A4D33` | `hsl(18.1 45.8% 74%)` `#DBB19E` | **new** (E10-T02): the destructive button under the pointer |
| `--scrim` (`bg-scrim`) | `hsl(33.3 10.8% 16.3% / 0.36)` | `hsl(0 0% 0% / 0.6)` | **new**, overlay behind dialogs and sheets (mock-ups); use instead of `bg-black/50` |
| `--chart-1` | `hsl(95.6 12.7% 48%)` `#778A6B` Sage 500 *adjusted* | `hsl(87.9 19.2% 71.4%)` `#B7C4A8` Sage 300 | |
| `--chart-2` | `hsl(204 17% 52%)` `#708999` Dusty Blue *adjusted* | `hsl(204 17% 71.2%)` `#A9B8C2` Dusty Blue 300 | |
| `--chart-3` | `hsl(345.7 15.1% 55%)` `#9E7B83` Mauve *adjusted* | `hsl(345.7 15.1% 72.7%)` `#C4AFB4` Mauve 300 | |
| `--chart-4` | `hsl(40.7 52.5% 42%)` `#A37F33` Ochre *adjusted* | `hsl(40.7 52.5% 68.6%)` `#D9BE85` Ochre 300 | |
| `--chart-5` | `hsl(30 34.9% 48%)` `#A57A50` Clay *adjusted* | `hsl(30 34.9% 66.3%)` `#C7A98B` Clay 400 | |
| `--heatmap-1` | `hsl(91 13% 49%)` `#7C8D6D` | `hsl(100.8 12.2% 42%)` `#66785E` | **new** (E09-T05): the activity heatmap, volume in quarters of the busiest day; the empty square is `--surface`. ≥ 3:1 on the background and on `--surface` |
| `--heatmap-2` | `hsl(93 14% 39.5%)` `#637357` | `hsl(95.6 12.7% 54%)` `#87997B` |  |
| `--heatmap-3` | `hsl(96.8 15.9% 29.5%)` `#49573F` | `hsl(90 17% 68%)` `#ADBBA0` |  |
| `--heatmap-4` | `hsl(96.8 18% 18.5%)` `#2D3827` | `hsl(87.9 30% 84%)` `#D7E2CA` | the most volume: darkest in light, lightest in dark |
| `--qr-background` / `--qr-foreground` (`bg-qr-background`, `fill-qr-foreground`) | Sand 50 / Bark 900 | same as light | **new** (E05-T05): the invite QR code's tile and modules, declared on `:root` only (like `--avatar-*`), so the code stays dark-on-light in the dark theme: many scanners can't read inverted codes. Checked at ≥ 4.5:1 (13.3:1) |

Decisions behind the values:

- **Chart colors in the light theme are darkened** so every series is ≥ 3:1 against the background and cards (WCAG 1.4.11, graphical objects). The 300 pastels are 1.9–2.8:1 on Sand 50; the mock-ups already darkened series 2 the same way. The dark theme uses the original pastels (the "lighter variants").
- **`--border` vs `--input`.** Dividers stay the soft Sand 200 / `#3A352F` from the mock-ups (1.3:1 / 1.4:1): they separate content but aren't needed to identify a control, so WCAG 1.4.11 doesn't apply, and 3:1 dividers would make the UI heavy. Any border that is the only thing showing a control's boundary (outlined button, checkbox, unfilled input) uses `border-input` (≥ 3:1). Filled inputs/steppers on `bg-surface` (as in the mock-ups) are identified by their label and fill.
- **Colors as `hsl()` values** (not bare `H S% L%` channels): Tailwind v4 builds opacity modifiers with `color-mix()`, so full values work everywhere and the contrast script can parse them directly.
- **Themes switch on a `.dark` class** (`@custom-variant dark`), set on `<html>` by next-themes (see [Themes](#themes-light--dark--system-e02-t02)).

**Adding or changing a token:** declare it under both `:root` and `.dark` in `resources/css/app.css` (aliases that point at other tokens go in the shared `:root, .dark` block), map it in `@theme inline` as `--color-<name>: var(--<name>)`, add a swatch to `resources/js/features/developer-tools/tokens/token-catalog.ts`, add any text/UI pair it forms to `scripts/contrast/contrast-pairs.mts`, run `npm run check:contrast`, and update the table above.

Preview every token in both themes at `/dev/tokens` (dev only, see README → Dev pages).

## Themes: light / dark / system (E02-T02)

Code: [`resources/js/components/common/theme/`](../resources/js/components/common/theme/).

- **Provider.** `ThemeProvider` wraps the app in the root layout: [next-themes](https://github.com/pacocoursey/next-themes) with `attribute="class"`, themes `light` / `dark` / `system`, default `system`, stored in local storage under `theme` (survives reloads and browser restarts, synced across tabs). `system` follows the OS setting live. Transitions are disabled for the moment of the switch, so the whole UI changes in one frame.
- **No flash.** next-themes renders an inline script that sets the `light`/`dark` class and `color-scheme` on `<html>` while the HTML is parsed, before the first paint and long before React hydrates. `<html>` has `suppressHydrationWarning` because of it (only that element's attributes are exempt). If a Content Security Policy is added later, the inline scripts need a nonce (next-themes takes a `nonce` prop).
- **Browser UI color.** `ThemeColorSync` keeps `<meta name="theme-color">` equal to the rendered page background. It reads the color from the page (`getComputedStyle(body).backgroundColor`, i.e. `--background`) instead of repeating the hex values, so `app.css` stays the only place colors are defined and no `raw-color-allowed` exemption is needed. A script at the start of `<body>` in `app.html` sets it before the first paint; afterwards a `MutationObserver` on the `<html>` class follows every change. Next's static `viewport.themeColor` was not used: it can only follow the OS (`media="(prefers-color-scheme: …)"`), not an explicit choice, and would duplicate the colors.
- **Toggle.** `ThemeToggle` is a segmented radio group (Light / Dark / System with lucide `Sun` / `Moon` / `Monitor`, 20 px, 1.5 stroke) inside a `fieldset` with the legend "Theme": Tab enters the group, the arrow keys change the theme, and screen readers announce the legend and the checked option. Pill shaped like the mock-ups' segmented person chips (options `rounded-full`, the frame 24 px so it stays a pill on one row and a rounded box when the options wrap, E04-T04; 44 px targets, `border-input` because the border shows the control's boundary); the checked option is `bg-primary-soft` + semibold, like the active desktop nav item. The mock-ups have no theme switch design, so this follows those patterns. Labels are the `common.theme` / `themeLight` / `themeDark` / `themeSystem` messages (use-intl); `THEME_PREFERENCE_OPTIONS` in `theme-preferences.ts` maps each choice to its message key and icon for the toggle and the avatar menu. The server can't know the stored theme, so no option is checked until hydration; the page itself is already in the right theme.
- **Where.** Landing page (`resources/js/pages/Landing.tsx`) and sign-in page, `/dev/tokens`, the avatar menu (E02-T06) and the settings page (E04-T04).
- **Saving to `profiles.theme` (E04-T04).** `ThemeToggle` and `useThemePreference()` take an optional `onThemePreferenceChange(preference)` callback, called after the theme is applied locally. Signed-in pages (avatar menu, settings) pass `saveThemeToProfile`, which calls the `savePreferences` Server Action and shows "Saved" (see [Settings page](#settings-page-e04-t04)); after a sign-in `ApplySavedPreferences` applies `profiles.theme` with next-themes' `setTheme()` once per session. Values are the same strings as the `profiles.theme` column (`light` | `dark` | `system`, see [data model](data-model.md)).
- **Styling.** Components never check the theme in JS for colors: tokens switch with the class, and `dark:` utilities exist for the rare exception.

## Language: Lietuvių / English (E03-T02)

Code: [`resources/js/components/common/language/`](../resources/js/components/common/language/).

- **Switcher.** `LanguageSwitcher` is a `SegmentedControl` like `ThemeToggle` (legend `common.language`, "Language" / "Kalba"; no icons): Tab enters the group, the arrow keys switch, and the checked option is the current language. The options are the native names from `LOCALE_NATIVE_NAMES` ("Lietuvių", "English", never translated), each with its own `lang` attribute so screen readers pronounce it in that language. Unlike the theme, the language is known on the server (it is the URL), so the current one is checked in the prerendered HTML. The mock-ups have no design for it; it sits above the theme toggle on the landing page.
- **Avatar menu.** `AccountMenu` offers the same choices as `menuitemradio` items (a form control inside `role="menu"` would be unreachable by keyboard, see Layout → `AccountMenu`), with the same `lang` attributes.
- **Behaviour.** Both use `useLocaleSwitch()`: the same path **and query** open in the other locale (`/lt/sessions/123?tab=x` → `/en/sessions/123?tab=x`, an Inertia visit), and the choice is saved in the `locale` cookie (one year), so `/` and paths without a locale open in it next time. The query is read from `window.location` when switching, not with `useSearchParams()`, so pages stay fully prerendered without a Suspense boundary. Picking the current language does nothing.
- **Saving to `profiles.locale` (E04-T04).** `LanguageSwitcher` and `useLocaleSwitch()` take an optional `onLocaleChange(locale)` callback, called after the switch starts (cookie written). Signed-in pages (avatar menu, settings) pass `saveLocaleToProfile` (the `savePreferences` Server Action + "Saved"); after a sign-in `ApplySavedPreferences` opens the same path in `profiles.locale` once per session (see [Settings page](#settings-page-e04-t04)).
- **Where.** Landing page (`resources/js/pages/Landing.tsx`) and sign-in page, the avatar menu and the settings page (E04-T04).

## Typography

- Font: **Inter** (variable), self-hosted with `@fontsource-variable/inter` (imported in `resources/css/app.css`; `--font-sans`, the default). It includes the Lithuanian letters (ą, č, ę, ė, į, š, ų, ū, ž).
- Scale: 12 / 14 / 16 (body) / 18 / 20 / 24 / 30 px = `text-xs` / `text-sm` / `text-base` / `text-lg` / `text-xl` / `text-2xl` / `text-3xl`, plus `text-4xl` (36 px) for hero numbers (best lift on Progress). Other Tailwind sizes are removed. The mock-ups use in-between sizes (11, 13, 15, 17, 22, 26, 32, 40 px); implementations snap them to the nearest step.
- Weights: 400 body, 500 labels, 600 headings = `font-normal` / `font-medium` / `font-semibold`; the other weights (`font-bold`, …) are removed. No bold-heavy UI.
- Numbers in logging and charts use `font-variant-numeric: tabular-nums` (Tailwind's built-in `tabular-nums` utility).

## Spacing, shape, elevation

- 4 px spacing grid (`--spacing: 0.25rem`: `p-1` = 4 px, `p-4` = 16 px); page gutter 16 px mobile (`px-4`), 24 px desktop (`lg:px-6`).
- Radius (from the mock-ups): `rounded-sm` 10 px, `rounded-md` 12 px (compact buttons), `rounded-lg` 14 px (buttons, inputs, steppers — the default for controls), `rounded-xl` 18 px, `rounded-2xl` 20 px (cards), `rounded-3xl` 24 px (sheets), `rounded-full` for avatars/chips. Other Tailwind radii are removed. The E02-T01 epic text said 8 px controls / 12 px cards; the mock-ups (the reference for look and layout) consistently use 10–14 px controls and 18–24 px cards, so those were kept.
- Elevation: borders over shadows; one soft shadow level for popovers and dialogs.
- Motion: 150–200 ms ease-out; respect `prefers-reduced-motion`.

## Core components

| Component | Notes |
|---|---|
| Button | `primary`, `secondary`, `ghost`, `destructive`; sizes sm/md/lg |
| Input, Textarea, NumberStepper | NumberStepper for weight (±2.5 kg) and reps (±1) |
| Combobox (searchable autocomplete) | Debounced search, keyboard navigation, highlighted match, "Create '…'" item at the bottom when no exact match |
| Chip / Tag | Removable, used for tags and participants |
| Avatar + AvatarStack | Participants in session cards |
| Card, Sheet (bottom on mobile), Dialog | |
| Tabs, SegmentedControl | Dashboard slices (the session's participant switcher is a chip row, E08-T04) |
| Toast | Muted colors, auto-dismiss 4 s |
| EmptyState | Illustration-free: icon + one sentence + action |
| Skeleton | Loading states |
| Charts | Line (exercise progress, volume included, E09-T03: Recharts, only in that page's chunk), all using `--chart-*` tokens |

### Implementation (E02-T03)

Code: [`resources/js/components/ui/`](../resources/js/components/ui/), previewed with every variant in both themes at `/dev/ui` (dev only). Built like [shadcn/ui](https://ui.shadcn.com/) (Radix primitives from the `radix-ui` package, Tailwind classes, `cn()` from `resources/js/lib/utils/cn.ts`), but written by hand and restyled with the tokens; `components.json` makes later `npx shadcn add` output land in the same place. Components take their text through props or children; built-in default labels ("Close", "Loading", "Remove …") are translated in the `ui` message namespace (E03-T03; counts as ICU plurals), so the components need an `IntlProvider` above them (the root layout has one; tests use `renderWithIntl()`).

| Component | File · exports | Notes |
|---|---|---|
| Button | `button.tsx` · `Button` | `variant` primary (fill) / secondary (outlined, `border-input`) / ghost / destructive; `size` sm 44 px (radius 12, 14 px) / md 48 px / lg 56 px (the mock-ups' main buttons) / `icon` 44 × 44 round. `isLoading` shows a spinner, sets `aria-busy` + `aria-disabled` and swallows clicks and submits, but keeps focus (not `disabled`); `loadingLabel` names it. `asChild` styles a `<Link>`. |
| Input, Textarea | `input.tsx` · `Input`; `textarea.tsx` · `Textarea` | Filled like the mock-ups: `bg-surface`, no border, 56 px, radius 14, 16 px text (no iOS zoom). `aria-invalid` adds a destructive ring. |
| Label, FormField | `label.tsx` · `Label`; `form-field.tsx` · `FormField` | `<FormField label help error><Input /></FormField>` sets `id`, `aria-describedby` (help, error) and `aria-invalid` on its single child; `isLabelHidden` for icon search fields. |
| Card | `card.tsx` · `Card`, `CardHeader`, `CardTitle` (`as` h2–h4), `CardDescription`, `CardContent`, `CardFooter` | Fill only, no border or shadow, radius 20, padding 20; `variant="soft"` = `bg-primary-soft` (active session card). |
| Dialog | `dialog.tsx` · `Dialog`, `DialogTrigger`, `DialogContent` (`closeLabel`), `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`, `DialogClose` | Radix Dialog: focus trap, `Esc` / scrim close, focus back to the trigger. Centered, max 448 px, radius 20, `bg-popover`, border + the one shadow, × button 44 px. Footer stacks full-width buttons on mobile. |
| Sheet | `sheet.tsx` · `Sheet`, `SheetTrigger`, `SheetContent` (`size` default / `full`), `SheetHeader`, `SheetTitle`, `SheetDescription`, `SheetFooter`, `SheetClose` | Same Radix Dialog behavior. **< 1024 px: bottom sheet** (radius 24 top, drag-handle bar, max 90 dvh, safe-area padding); **≥ 1024 px: full-height panel on the right** (448 px). The handle is a visual only (no drag to dismiss). `size="full"` (E02-T04): on mobile it fills the *visual* viewport (`--visual-viewport-height/-top`, set from `window.visualViewport` while open, fallback `100dvh`), so it shrinks above the iOS on-screen keyboard; square corners, no handle, top padding clears the notch. |
| Popover | `popover.tsx` · `Popover`, `PopoverTrigger`, `PopoverAnchor`, `PopoverContent` | Radix Popover; radius 18, border + shadow. Base for the Combobox (E02-T04); `PopoverAnchor` positions it against another element than the trigger. |
| Combobox | `combobox/combobox.tsx` · `Combobox<T>` | See **Combobox (E02-T04)** below. |
| NumberStepper | `number-stepper/number-stepper.tsx` · `NumberStepper`; `number-stepper-presets.ts` · `NUMBER_STEPPER_PRESETS` | See **NumberStepper (E02-T05)** below. |
| DropdownMenu | `dropdown-menu.tsx` · `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem` (`variant="destructive"`), `DropdownMenuLabel`, `DropdownMenuSeparator`, `DropdownMenuRadioGroup` + `DropdownMenuRadioItem` (E02-T06, ✓ on the checked one) | Radix menu: arrows, typeahead, `Esc`; 44 px items with a ring on keyboard focus. Only menu items are reachable inside (Tab is kept in the menu), so pick-one choices are radio items, never a form control. Sub-menus, checkbox items and shortcuts are not wrapped yet (add when needed). |
| Tabs | `tabs.tsx` · `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` | Underline tabs from the Sessions mock-up: 44 px, active = foreground underline + semibold; counts go in the label. |
| SegmentedControl | `segmented-control.tsx` · `SegmentedControl` | Native radios in a `fieldset` (arrow keys, announced as a radio group); pill with `border-input` (frame radius 24 px, so options that wrap onto a second row at 360 px stay inside a rounded box, E04-T04), checked = `bg-primary-soft`; options take an `icon` (lucide icon or small Avatar) and a `lang` (label in another language, E03-T02). `ThemeToggle` and `LanguageSwitcher` are built on it. |
| Toast | `toast.tsx` · `Toaster` (root layout), `showToast(message, { description, action, id })` (`id` replaces the toast with that id instead of stacking, E04-T04); drawn by `toast-renderer.tsx`, loaded on demand | [sonner](https://sonner.emilkowal.ski/), unstyled + token classes: inverted (foreground fill, background text) like the mock-ups, radius 14, bottom center (96 px up on mobile, clear of the bottom nav), **4 s**, polite live region, Alt+T focuses it. |
| Avatar, AvatarStack | `avatar.tsx` · `Avatar`, `getInitials`, `getAvatarFillClassName`; `avatar-stack.tsx` · `AvatarStack` | Photo or up to two initials on one of the new `--avatar-1..5` fills (the 300 pastels, Bark 900 text, same in both themes; picked from the name). Sizes 26 / 40 / 44 / 72 px (`xl`, E05-T05: the inviter on an invite page). `isDecorative` when the name is written next to it. The initials are drawn by CSS, so they are never read or expected in a control's name (E10-T02). AvatarStack: labelled list, overlap with a ring in `--avatar-ring` (set it to the surface color on cards), "+N" with screen-reader text. |
| Chip, Badge | `chip.tsx` · `Chip`; `badge.tsx` · `Badge` | Chip: 40 px `bg-primary-soft` pill, optional `icon`, `onRemove` adds a × (32 px visual, 44 px hit area via a transparent `::after`; Enter / Space / Delete / Backspace). Badge: 20 px status label in neutral / primary / success / warning / warning-soft / destructive (the PR badge is `warning-soft`, E08-T08: the mock-up's muted ochre tint; `warning`'s fill is louder, in dark mode especially). |
| Skeleton | `skeleton.tsx` · `Skeleton` | `bg-muted` pulsing block, `aria-hidden`; mark the region `aria-busy` and say "Loading" once. |
| EmptyState | `empty-state.tsx` · `EmptyState` | `icon` + one-sentence `message` + optional `action`, centered, no illustration. |

### Combobox (E02-T04)

Searchable picker for exercises, machines, tags and buddies (`resources/js/components/ui/combobox/`), built from Popover / Sheet + [cmdk](https://cmdk.paco.me/) 1.1.1 with cmdk's filtering off (`shouldFilter={false}`): results come from `onSearch`.

```tsx
<FormField label="Machine">
  <Combobox
    label="Machine"                     // names trigger, input, list; sheet title on phones
    placeholder="No machine"
    onSearch={(query, { signal }) => searchMachines(query, { signal })}
    getKey={(machine) => machine.id}
    getLabel={(machine) => machine.name}
    renderItem={(machine, { highlightedLabel, isSelected }) => highlightedLabel} // optional
    initialItems={recentMachines}        // shown before typing
    value={machine} onChange={setMachine} // or `multiple` with arrays
    allowCreate onCreate={(name) => createMachine(name)}
  />
</FormField>
```

- **Search.** `onSearch(trimmedQuery, { signal })` runs 200 ms after the last keystroke; the previous request's `AbortSignal` is aborted and a late answer to an older query is ignored. While waiting a spinner shows in the input and the list is empty (no stale results, no create option for an older query). An empty query shows `initialItems` without searching. Rejections show `errorText`.
- **Create.** With `allowCreate`, a sticky last option **Create “{query}”** (dashed, 52 px, as in the "Add exercise" mock-up) appears once results for the current query have arrived and none has `normalizeSearchText(getLabel(item)) === normalizeSearchText(query)` (trimmed, lowercase, accents removed). `onCreate` gets the trimmed query; adding the new item to `value` is the owner's job. Single mode closes; multiple mode clears the query and stays open.
- **Highlight.** Matches are wrapped in `<mark>` (semibold, no fill, like the mock-up's bold match), accent- and case-insensitively: "spaudimas" marks "Špaudimas" and "spaudimas".
- **Keyboard and screen readers.** The input is `role="combobox"` with `aria-controls` → `listbox` and `aria-activedescendant` → the highlighted `option` (`bg-primary-soft`); ↑ / ↓ / Home / End move, Enter picks, Esc closes and returns focus to the trigger. Chosen options have `aria-checked="true"` and a check icon. A polite `role="status"` says "Loading", "N results", the empty text or the error. The trigger is named "{label} {value or placeholder}" (`aria-labelledby`) so the current value is read out; FormField's `aria-describedby` is passed on; its `aria-invalid` becomes a destructive ring (`data-invalid`), since buttons can't be `aria-invalid`.
- **Multiple.** Selected items are removable Chips in the field (a labelled list); the popover anchors to the whole field. Removing a chip moves focus to the next chip, else the previous, else the trigger.
- **Layout.** ≥ 1024 px: popover as wide as the field, max 26 rem tall, list scrolls under the sticky create option. < 1024 px: `Sheet size="full"` titled with `label`, input focused at the top, list fills the rest above the keyboard.
- **Options added for the exercise picker (E06-T03).** `initialItemsHeading` heads `initialItems` (a cmdk group: muted 14 px medium heading, announced as the group's name); `minQueryLength` (default 1) leaves shorter queries unsearched, so the initial items stay, with no highlight and no create option; `isExactMatch(item, normalizedQuery)` replaces the label comparison that hides the create option (the exercise search compares every language's name); `onOpenChange` reports opening and closing; `trigger` (single mode) replaces the field with the owner's own element, e.g. a button, rendered `asChild` (the popover is then 384 px wide instead of the field's width).
- Default strings are in the `ui` message namespace (`comboboxCreate`, `comboboxResultCount` — an ICU plural: "1 rezultatas", "2 rezultatai", "10 rezultatų" —, `comboboxNoResults`, `comboboxSearchFailed`, `comboboxSearch`); each has a prop.

### NumberStepper (E02-T05)

Weight and reps field with big − / + buttons (`resources/js/components/ui/number-stepper/`), as in the Live session mock-up: 56 px, radius 14, `bg-surface` without a border, 48 × 56 px buttons, value 20 px semibold `tabular-nums`, "—" while empty.

```tsx
<FormField label="Weight">
  <NumberStepper
    {...NUMBER_STEPPER_PRESETS.weight}  // step 2.5, min 0, max 999.75, 2 decimals, unit "kg"
    label="Weight"                      // names the spinbutton and the −/+ group
    value={weight}                      // number | null (null shows "—")
    onChange={setWeight}                // gets the parsed number, never the text
    locale="lt"                         // optional; defaults to the page's locale
  />
</FormField>
```

`NUMBER_STEPPER_PRESETS.reps` is step 1, min 1, max 999, 0 decimals (matching `sets.weight_kg numeric(6,2) ≥ 0` and `sets.reps 1..999`).

- **Typing.** `inputmode="decimal"` when `decimals > 0`, else `numeric` (the phone keypad). `,` and `.` are both accepted and spaces ignored (`57,5`, `57.5`, ` 57,50 ` → 57.5); extra decimals are rounded half away from zero on the digits (`57,555` → 57.56, `10,5` reps → 11). A valid in-range number goes to `onChange` while typing; on blur or Enter the number is clamped to min/max and shown again with the locale's separator (`57,5` in `lt`, `57.5` in `en`, `Intl.NumberFormat`, no grouping, no trailing zeros); anything that isn't a number (or an empty field) reverts to the last valid value. Focusing selects the text so typing replaces it.
- **Buttons.** A press steps at once; holding repeats after 400 ms at intervals shrinking by 15 % per step from 200 ms to 50 ms (about 20 steps in 2 s), and stops on release, pointer leave/cancel, blur, unmount or at a bound. The button at a bound is `aria-disabled` (stays focusable). No context menu, text selection or iOS callout on a long press. Steps are integer math scaled by 10^decimals (no drift) and are **not snapped** to multiples of the step (58.75 + 2.5 = 61.25). From empty either button sets `min`.
- **Keyboard and screen readers.** The input is a `spinbutton` (`aria-valuenow/min/max`, `aria-valuetext` "57,5 kg"); ↑ / ↓ step, Page Up / Page Down step 10× (Home / End keep moving the caret). Buttons are named "Sumažinti 2,5 kg" / "Increase by 1" (`ui.numberStepperDecrease` / `ui.numberStepperIncrease` in the active language, `decreaseLabel` / `increaseLabel` props) inside a `group` named by `label`. After a button tap, and once on release of a hold (not on every repeat), the new value is announced in a polite `role="status"`; arrow-key changes rely on the spinbutton's own value text. FormField's `id`, `aria-describedby` and `aria-invalid` go on the input (destructive ring).
- Helpers (pure, unit-tested): `number-stepper-values.ts` (`parseDecimalInput`, `clampValue`, `isWithinRange`, `stepValue`, `createValueFormat`), `use-auto-repeat.ts` (`useAutoRepeat`, `getAutoRepeatDelay`).

Rules the components follow (and new ones should):

- **Focus.** Every interactive element shows a 2 px `--ring` outline 2 px outside it on keyboard focus (`FOCUS_RING_CLASS_NAME` in `focus-ring.ts`); where an outline doesn't fit (segmented options, menu items) a 2 px `ring-ring` box-shadow.
- **Touch targets.** At least 44 × 44 px at every size, desktop included (no smaller "desktop" variants); small visuals get a padded hit area. Check every control on `/dev/ui` at 390 px.
- **Elevation.** Cards, inputs and chips use fills; popovers, menus, dialogs and sheets add a border and the single shadow level `shadow-overlay` (`--overlay-shadow`, darker in the dark theme). Tailwind's other shadow sizes are removed.
- **Motion.** Overlays fade / pop (`animate-pop-in`, scale 0.96 → 1) or slide (`animate-sheet-in-bottom` / `-right`) in 200 ms and out in 150 ms, ease-out; colors transition in 150 ms. With `prefers-reduced-motion` one rule in the base layer of `app.css` sets every animation and transition to 0 s (the spinner and skeleton pulse stop too).
- **Icons.** lucide at 20 px, `strokeWidth={1.5}`, `aria-hidden` when decorative; the chip × is 16 px to fit the 32 px button.

## Layout

- Mobile: bottom navigation with 4 items — **Home**, **Sessions**, **Progress**, **Buddies**; settings via avatar menu. No count badges on nav items; pending invitations and requests are surfaced on Home and in tab labels.
- Desktop (≥ 1024 px): left sidebar with the same items; content max width 1180 px.
- Header: page title, language switch and theme toggle in avatar menu.
- Scroll bars are hidden in the app shell (`scrollbar-width: none`); content still scrolls by touch, wheel and keyboard.

### App shell (E02-T06)

The signed-in layout (`resources/js/layouts/signed-in-layout.tsx`) renders `AppShell` (`resources/js/components/common/app-shell/`). Which navigation shows is pure CSS (`lg:hidden` / `hidden lg:flex`), so server and client render the same markup.

- **Bottom navigation** (`BottomNav`, < 1024 px): fixed, `bg-background`, top border, 4 equal columns; 76 px (`--bottom-nav-height`) plus `env(safe-area-inset-bottom)` (`--bottom-nav-inset`), padding 6 / 8 / 14 px + the inset. Item: 24 px lucide icon (stroke 1.5) over a `text-xs` label; active `text-primary font-semibold` with `aria-current="page"`, others `text-muted-foreground font-medium`.
- **Sidebar** (`SidebarNav`, ≥ 1024 px): 216 px, sticky, right border, app name on top, text-only items `min-h-11 rounded-sm px-3 text-sm`, active `bg-primary-soft font-semibold` with `aria-current="page"`.
- A section stays active on its detail pages (`/lt/sessions/123` → Sessions; `isNavItemActive` in `nav-items.ts`). Settings is not a section: nothing is active there. Items and routes: `NAV_ITEMS` (Home = `dashboard`).
- **Page area**: `max-w-content` (1180 px, `--container-content`), left-aligned next to the sidebar as in the mock-up; padding 28 px top / 16 px sides on phones (plus the notch / landscape safe-area insets) and room for the bottom navigation below; 24 px sides at `lg`, 36 × 48 px from `xl`. A "Skip to content" link is the first focusable element.
- **Viewport**: the root layout exports `viewport` with `viewport-fit=cover`, which makes `env(safe-area-inset-*)` work (bottom navigation, page padding, full-height Sheet).
- **Focus stays clear of the bars** (E10-T02): `scroll-padding-bottom` on `<html>` is the bottom navigation, plus the Add exercise bar where one is on the page (`data-bottom-bar`).
- **Scroll bars**: hidden for `<html>` while a shell is on the page (`html:has([data-app-shell])`) and inside the shell (`app.css`).
- **Toasts** sit 20 px above the bottom navigation (96 px + the inset) below 1024 px, 24 px up on desktop (`--toast-offset-bottom`; sonner's own mobile breakpoint is 600 px, so the offset is set in CSS).

### Page patterns (E02-T06)

`resources/js/components/common/page/`:

- `PageHeader({ title, backHref?, action? })` — the `<h1>` (text, or a control naming what the page is about, as the exercise switcher in E09-T03) (24 / 30 px; 18 / 24 px on detail pages), a back link (44 px ghost icon button, "Back") when `backHref` is given, an optional page `action` (E05-T02: the Buddies page's round **+**) and the avatar menu on the right. The back button is a link to the parent page, not `history.back()`, so it works when the page was opened directly.
- `AccountMenu` (in `app-shell/`) — the avatar menu: **Language** (Lietuvių / English, `menuitemradio`, opens the same path and query in the other locale and saves the `locale` cookie, see [Language](#language-lietuvių--english-e03-t02)), **Theme** (Light / Dark / System, `menuitemradio`, applies at once and keeps the menu open), both saved to the profile with a "Saved" toast once the user is loaded (E04-T04), **Settings** (link), **Sign out** (E04-T01, lucide `LogOut`, the last item; posts to `/sign-out`, which ends the session and opens the landing page). Since E04-T01 the button shows the signed-in user's `Avatar size="lg"` (44 px, the Google photo or the initials on a pastel fill, as on the mock-up's Home header) and keeps its accessible name ("Account, language and theme"); the menu opens with the user's name (semibold) and email (muted) as a label. It is a Radix menu: Enter / Space / ↓ open it, arrows / Home / End move, Esc closes and returns focus. The theme is offered as menu radio items rather than the `ThemeToggle` radio group because a Radix menu keeps Tab inside and moves only between menu items, so a form control inside a `role="menu"` would be unreachable by keyboard (and invalid ARIA). The user comes from `useAccount()` (`components/common/auth/`).
- `PageAnnouncer` (E10-T02, in the root layout) — after an Inertia visit to another path reads the new page's title and, if the pressed link went away, focuses the page's content.
- `PageSkeleton` — `loading.tsx` of every section: header row, a card and three rows; `aria-busy` with one "Loading" status for screen readers.
- `SectionError({ error, retry, titleKey })` — `error.tsx` of every section: keeps the page header (so navigation, language and theme still work), a `role="alert"` block with a translated title, description and **Try again** (`retry()`), and reports the error to Sentry. The error message is never shown.
- Placeholder pages use `EmptyState` with a section icon and one sentence.
- Titles: each page's `generateMetadata` uses `getSectionMetadata(params, "<nav key>")` → "Treniruotės · Gym Tracker" (template in the `(app)` layout).

### Sign-in (E04-T01)

Not in the mock-ups (the canvas has no sign-in, landing or settings screens), so it follows the landing page: one centered column on `bg-background` with a `bg-surface` card (the app mark, "Sign in", the app name and **Continue with Google**, full width) and, below it, the `LanguageSwitcher` above the `ThemeToggle`; safe-area padding top and bottom. A sign-in that didn't complete comes back with an alert under the button.

### Privacy policy (E10-T05)

`/[locale]/privacy` (`pages/Privacy.tsx`), signed in or not, linked from the landing page's and the sign-in page's footer and from Settings (`PrivacyPolicyLink`, underlined). One column of at most 672 px: a back arrow (Settings, or the landing page for guests), the title, one sentence of summary, the date of the last change, then a heading and short paragraphs in muted text per question, and the language and theme switchers at the end.

**"Deleted user" / „Ištrintas naudotojas“** (`useDeletedUser()`): stands in for whoever deleted their account, with the initials avatar: at the end of a session's participants and companions, as who logged a set or saved a note, and as an exercise's creator.

### Landing page (E04-T05)

`/[locale]` for signed-out visitors (signed-in users are redirected to Home). Not in the mock-ups (the canvas has no landing screen), so it is built from the existing patterns and the earth-tone tokens, with one primary action:

- One centered column on `bg-background`, at most 448 px wide on phones and tablets (896 px from 1024 px), 16 px gutters, safe-area padding top and bottom.
- **Header:** a 56 px `bg-primary-soft` circle with lucide `Dumbbell` (28 px, `text-primary`) as the app mark, the app name as the `h1` (30 px, semibold), the value proposition (18 px, `text-muted-foreground`), then **Continue with Google**: the primary `Button` `size="lg"` (56 px, radius 14, the mock-ups' main button), full width below 640 px (thumb reach), at least 288 px wide above. It sits right under the value proposition so it is in view without scrolling at 360 × 740. While the browser leaves for Google it shows the button's spinner ("Opening Google sign-in" for screen readers); if that fails, a `role="alert"` line in `text-destructive` below it says so and the button works again. No Google logo: the button is the app's primary color like every main action, and Google's logo may only be used in its own colors, so the text says it.
- **Benefits:** three `Card`s (radius 20, `bg-card`, no shadow), each a 40 px `bg-primary-soft` circle with a lucide icon (`Users`, `History`, `ChartLine`; 20 px, 1.5 stroke, `text-primary`), an `h3` (16 px, semibold) and one muted 14 px sentence. One column on phones, three columns from 1024 px. The section has a visually hidden `h2` ("Why Gym Tracker").
- **Switches:** the `LanguageSwitcher` above the `ThemeToggle`, centered at the bottom (`mt-auto`), under a visually hidden `h2` ("Language and theme"). They change only this device; after the first sign-in a new profile takes these values (E04-T04).
- **Open Graph image** (`/og-image-{locale}.png`, 1200 × 630, generated from `/dev/og-image/{locale}` with `npm run og:images`): the light theme's `--background`, the mark in `--primary` on `--primary-soft`, the app name in `--foreground`, the tagline ("Train together, track together.") in `--muted-foreground` and the three benefit titles as `--surface` pills. It is a screenshot of a React card drawn with the tokens and Inter (`resources/js/features/landing/open-graph/`); regenerate it after changing them.
- Checked at 360 px in both languages and themes (no horizontal scroll; the three Lithuanian theme options wrap onto two rows), and with Lighthouse (mobile).

### Settings page (E04-T04)

`/[locale]/settings`, opened from the avatar menu. Not in the mock-ups (no settings screen on the canvas), so it is built from the existing patterns:

- `PageHeader` with the back link to Home (settings isn't a navigation section, so nothing in the nav is active), then one column of `Card`s, `gap-5`, at most 672 px wide on desktop. Each card has an `h2` title (`CardTitle as="h2"`) and a muted one-line description.
- **Account:** `Avatar size="lg"` (photo or initials; decorative because the name is written next to it), then a definition list — "Name" / "Email" as muted 14 px labels, the name semibold, the email breaking anywhere (long addresses at 360 px). Plain text, no inputs: the description says "Managed by Google: …". **Manage account** (secondary button, lucide `UserCog`) opens the Google account (myaccount.google.com) in a new tab, where the name and photo come from.
- **Preferences:** the `LanguageSwitcher` above the `ThemeToggle` (the same order as on the landing page), with the description "Saved to your account, so they follow you to every device you sign in on." Every change applies at once and a toast says **Saved** / **Išsaugota** (one toast, replaced on every change; after a language switch it appears on the new page in the new language). If saving fails: "Couldn't sync to your account. The change applies on this device only."
- **Your data** (E10-T05): "Download everything you've logged, or delete your account and its data.", the **Privacy policy** link, **Export data** (secondary, `Download`; a spinner while the file is prepared, a toast when it fails) and **Delete account** (destructive, `Trash2`).
- **Deleting the account** opens the `ConfirmDialog` with what happens and a field, "Type DELETE to confirm" / "Patvirtinkite įrašydami TRINTI" (upper or lower case). The confirm button is always enabled; without the word it says so under the field and moves focus there. Afterwards the landing page opens with a toast.
- **Sign out:** a large secondary button with `LogOut` at the end, full width below 640 px.
- Checked at 360 px in both languages and themes (no horizontal scroll; the three Lithuanian theme options wrap onto two rows inside the control's rounded frame).

### Buddies / Add-buddy sheet (E05-T02)

`/[locale]/buddies`. The canvas has the Buddies page (`Buddies.dc.html`: round 44 px primary **+** top right, incoming request card, buddy rows) but no Add-buddy sheet, so the sheet follows the Combobox's phone sheet and the Buddies rows:

- **+ button**: `Button size="icon"` (primary, lucide `Plus`, 44 px round), named "Add buddy" / "Pridėti draugą", passed to `PageHeader` as `action` (left of the avatar menu). The page body is described under E05-T03 below.
- **Sheet** (`AddBuddyButton` in `resources/js/features/buddies/components/`): `Sheet size="full"` on phones (fills the visual viewport, so the field and results stay above the keyboard; the field gets focus on open), the 448 px right-hand panel from 1024 px. Title "Add buddy" in a 44 px header row. Content mounts only while open: each opening starts empty.
- **Search field**: `FormField` label "Email or name", help "Search by full email or name" (the scope's hint), `Input type="search"` (no auto-capitalize / correct; the browser's own clear button is hidden because it ignores the theme). Fewer than 3 characters are not sent. Debounced 200 ms, stale requests aborted (`useUserSearch()`, like `useComboboxSearch()`).
- **States** (one polite `role="status"` says Loading / "N people found" / no results / the error): idle — `EmptyState` with `Search` "Find friends who already use Gym Tracker."; loading — three skeleton rows (40 px circle + 144 px bar); no results — `SearchX` "No one found. Check the email or try another name."; error — `CloudOff` with **Try again** (secondary, sm).
- **Result rows** (`UserSearchResultRow`): like the mock-up's buddy rows — min 68 px, 40 px `Avatar` (decorative), name 16 px medium truncated, `border-b border-border` between rows. On the right, by relation: **Send request** (secondary sm), **Requested** (muted text with `Clock`) + a ghost 44 px × "Cancel request to {name}", **Accept** (primary sm, with "Wants to be your gym buddy" under the name), **Buddies** (muted text with `Check`). Buttons are named with the person ("Send request to Tomas"), contain the visible text. Statuses are text, not disabled buttons (readable, not announced as dead controls).
- **After an action** the row shows the new relation at once (no reload), focus moves to the row's new control (or the status text), and a toast confirms: "Request sent to {name}", "You and {name} are now gym buddies" (also when the send auto-accepted their request), "Request to {name} cancelled", "You’ve already sent {name} a request", "You and {name} are already gym buddies"; after a decline less than 30 days ago "You can’t send {name} a request yet" + "You can send a new one from {date}". A request that changed meanwhile → "This request has changed. The list is up to date now." and the search reloads; other failures show the translated `errors.*` text.
- Checked at 390 px and 360 px in both themes (idle, loading, results with all four relations, no results, toast) and at 1280 px; long names truncate, "Wants to be your gym buddy" wraps at 360 px.

### Buddies page requests, buddy list and Home's pending row (E05-T03)

From the Buddies and Home mock-ups (`Buddies.dc.html`, `Main.dc.html`); the sent-requests list isn't on the canvas (Q14 puts it in the Add-buddy sheet), so it follows the sheet's search rows.

- **Incoming request cards** (`IncomingRequestCard`) at the top of the Buddies page, newest first, in a list named "Buddy requests": `bg-surface`, radius 18 px (`rounded-xl`), padding 18 px, gap 16 px; a 40 px avatar and "**Tomas Žukauskas** wants to be your gym buddy" (name medium, wraps), then two equal columns: **Decline** (secondary = outlined, `border-input`) and **Accept** (primary), both `size="sm"` (44 px, radius 12, 14 px), named with the person ("Decline request from Tomas"). LT: "**Tomas** kviečia tapti treniruočių draugais" (gender-neutral). No separate Requests tab and no badge on the navigation.
- **Answering** is optimistic: the card disappears at once (an accepted person is added at the top of the buddy list), focus moves to the page content so it isn't lost, and a toast confirms ("You and {name} are now gym buddies" / "Request from {name} declined"). If the action fails the card comes back with the translated error toast; a request cancelled meanwhile says "This request has changed. The list is up to date now."
- **Buddy list** (`BuddyList`, minimal until E05-T04; completed below): the mock-up's rows (min 68 px, 40 px avatar, name 16 px medium, muted 14 px "Buddies since {date}", `border-border` dividers), most recently accepted first. E05-T04 adds the order by last shared session, "Last trained together", the row action, ⋯ menu and filter.
- **Empty state**: with no requests and no buddies one `EmptyState` (lucide `Users`, "Your gym buddies and buddy requests will appear here."); with buddies but no requests the card area is simply absent.
- **Sent requests** (`OutgoingRequestList`) in the Add-buddy sheet below the idle search state (they make room as soon as a search starts): a muted 14 px medium heading "Sent requests" (`h3`), then rows like the search rows — 40 px avatar, name, muted "Sent {date}" and a **Cancel** button (secondary sm, "Cancel request to {name}"). Empty: one muted line "Requests you send will appear here." Cancelling is optimistic like the cards (row gone at once, focus to the heading, rolled back with a toast on failure). A request the other user declined just disappears (no reason shown).
- **Home pending row** (`PendingBuddyRequestsLink`), from the mock-up's "2 session invitations" row: a link, min 52 px, radius 14 px (`rounded-lg`), 1 px `border-border`, padding 0 16 px, gap 12 px: an 8 px `bg-destructive` dot, "{count} buddy requests" (ICU plural, LT "2 draugystės kvietimai") and a muted 18 px chevron; opens the Buddies page. Hidden at 0. It sits at the bottom of Home, as on the mock-up, with the session invitations row above it (E07-T07; both use `PendingLink`).
- Checked at 390 px and 360 px in light and dark, EN and LT (long names wrap in the cards and truncate in rows; no horizontal scroll).

### Buddy list (E05-T04)

From the Buddies mock-up's rows (`Buddies.dc.html`); the ⋯ menu, confirmation, filter and empty-state button aren't on the canvas, so they use the core components.

- **No tabs.** Incoming request cards (E05-T03) sit above the list on the same page, as on the mock-up.
- **Rows** (`BuddyList`): min 68 px, `gap-3.5`, 40 px decorative `Avatar`, name 16 px medium (truncated), then two muted 14 px lines: "Last trained together {relative}" (`format.relative`, e.g. "3 days ago" / "prieš 3 dienas") or "Not trained together yet" / "Dar nesitreniravote kartu", and "Buddies since {date}". `border-border` dividers. Order: most recent shared session first, never-trained after, ties by name in the active language. Since E07-T02 the avatar and text are one link to the new session form with that buddy chosen, ending in the mock-up's muted 18 px chevron; the ⋯ sits outside the link. Its accessible name is what it shows, then "Start session" / "Pradėti treniruotę" (E10-T02).
- **⋯ menu**: a 44 px ghost icon button (lucide `Ellipsis`, muted), named "More actions for {name}" / "Daugiau veiksmų: {name}", opening a `DropdownMenu` (end-aligned) with **Remove buddy** (`variant="destructive"`, `Trash2`). A **long press** on the row (500 ms, cancelled by moving more than 10 px) or `contextmenu` (Android long press, right click) opens the same menu (`useLongPress()` in `resources/js/components/ui/`); the row has `select-none` and no iOS touch callout. The ⋯ button stays the accessible way in.
- **Confirmation**: a centered `Dialog` with `role="alertdialog"`: title "Remove buddy?" / "Pašalinti draugą?", description "You and {name} will no longer be gym buddies. Your past sessions together and their data stay as they are for both of you.", footer **Cancel** (secondary, focused first) and **Remove** (destructive); stacked full width on phones with Remove on top. Cancel returns focus to the row's ⋯.
- **Removing** is optimistic: the row disappears when the dialog has closed, focus moves to the page content, toast "{name} removed from your buddies" / "Pašalinta iš draugų: {name}"; on failure the row comes back with the translated error toast. Removing the last buddy shows the empty state.
- **Filter** (more than 10 buddies only): an `Input type="search"` above the list (56 px, `bg-surface`, no browser clear button), named "Filter buddies", placeholder "Filter by name"; matches anywhere in the name, ignoring case and accents. No match: a muted 14 px "No buddies match “{query}”." in a polite status.
- **Empty state** (no requests, no buddies): `EmptyState` (`Users`, "Your gym buddies and buddy requests will appear here.") with **+ Add buddy** (secondary `md`, lucide `Plus`) opening the Add-buddy sheet; secondary so the header's round + stays the screen's one primary action.
- Checked at 390 px (EN, LT) and 360 px (LT) in light and dark: list, open menu, dialog, filter with results and without, empty state; long names truncate, the Lithuanian "Paskutinė bendra treniruotė prieš 1 dieną" wraps to a second line at 390 px; no horizontal scroll.

### Invite link (E05-T05)

Not on the canvas (no invite or QR screen), so it follows the Add-buddy sheet (docs/open-questions.md Q14: the invite QR lives in the sheet) and the EmptyState / Card patterns.

- **Share my invite** in the Add-buddy sheet (`ShareInviteSection`), below the idle search state and above "Sent requests"; like them it makes room as soon as a search starts. A muted 14 px medium heading (`h3`) and one muted 14 px sentence ("Friends who aren’t on Gym Tracker yet can scan this code or open your link, then send you a buddy request."), then a bordered block (`rounded-2xl border border-border p-5`; a fill wouldn't show on the dark sheet, whose popover color is the surface): the **QR code** (`InviteQrCode`: 192 px SVG, `role="img"` "QR code of your invite link", dark modules on a light tile with the standard 4-module quiet zone in both themes via `--qr-foreground` / `--qr-background`, error correction M), the **link** as text (14 px, centered, breaks anywhere, `select-all`), then **Share** (`Share2`, only where the browser has the Web Share API: phones, some desktops) and **Copy link** (`Copy`, always), secondary `sm` buttons stacked full width on phones and side by side from 640 px. Copying confirms with the toast "Link copied" (or "Couldn’t copy the link. Select it and copy it yourself." outside a secure context); closing the share sheet does nothing; any other share failure copies instead.
- **Regenerate link**: a ghost `sm` button (`RefreshCw`) under the block, opening a centered `alertdialog` "Regenerate link?" — "Your current link and QR code will stop working. Anyone you’ve shared them with will need the new one." — **Cancel** (secondary) / **Regenerate** (primary). The button spins until the sheet shows the new link; toast "New link ready. The old one no longer works."
- **Invite page** `/{locale}/buddies/add/{code}` (`BuddyInvitePage`, inside the app shell, Buddies active): `PageHeader` "Buddy invite" with the back link to Buddies, then one centered column (max 448 px):
  - **Inviter** (`BuddyInviteCard`): a `Card` (centered text, gap 16 px) with the 72 px `Avatar`, the name (`h2`, 20 px semibold, wraps), one muted line for the relation and one action: **Send request** (primary `lg`, full width; named "Send request to {name}") — "Invites you to be gym buddies"; **Accept** (same button; "Wants to be your gym buddy": sending accepts their request); "Request sent. You’ll be buddies once they accept." or "You’re already gym buddies" with **Go to Buddies** (secondary, full width). After sending, focus moves to the new status line; the toasts are the search's ("Request sent to {name}", "You and {name} are now gym buddies", the cooldown message).
  - **Link no longer valid** / **This is your link** (`InviteMessage`): the EmptyState look (48 px `bg-surface` circle with `Link2Off` / `QrCode`), an `h2` title, one muted sentence and **Go to Buddies** (secondary).
- Checked at 390 px (EN, LT) and 360 px (LT) in light and dark: sheet with and without Web Share, copied toast, regenerate dialog, the four inviter states and both messages; the QR code in each screenshot was decoded back to the link; no horizontal scroll. "Kopijuoti nuorodą" next to "Dalintis" doesn't fit at 360 px, hence the stacked buttons on phones.

### Buddy notifications (E05-T06)

No design on the canvas; the standard Toast, with the `id` keeping one toast per event.

- **New request** (to the user): "{name} wants to be your gym buddy" / "{name} kviečia tapti treniruočių draugais" with the action **View** / **Peržiūrėti** (opens `/{locale}/buddies`). **Request accepted** (the user's own): "You and {name} are now gym buddies" (the text the accepting side sees too), no action. If the name can't be read: "You have a new buddy request" / "Your buddy request was accepted".
- Shown on every page of the signed-in area; the page underneath updates at the same time (cards, buddy list, Home's pending row). Nothing for the user's own actions (their buttons confirm them), declines, cancellations or removals (those only update the page), and no toast for changes that happened while the app was asleep: the refreshed page shows them.

### Exercise picker (E06-T03)

From the canvas's "Add exercise" artboard (`ExercisePicker.dc.html`: title, search field, rows of name with the match in bold and the machine muted, dashed **Create “squ”** at the bottom). `ExercisePicker` (`resources/js/features/exercises/components/`) is the Combobox with:

- **Trigger:** by default the Combobox field ("Find an exercise" / "Raskite pratimą", named "Add exercise …"); the session page passes its own **Add exercise** button as `trigger`. Previewed on `/dev/ui` with both, against the live endpoints.
- **Before typing:** "Recently used" / "Neseniai atlikti" (up to 8, newest first) or, for a user who has logged nothing, "Popular exercises" / "Populiarūs pratimai" (the catalog's curated `popular` list). Loaded when the picker mounts and again on every opening (the last list stays meanwhile); if that fails the list starts empty and typing still works. One character keeps this list (search starts at 2).
- **Results:** ranked by the server (E06-T02), 200 ms after the last keystroke, previous request aborted. Rows: 64 px min, the display name 16 px with the query's match in a `<mark>` (semibold, no fill; a result matched through its other language's name or a typo has no mark), the machine in muted 14 px below (the mock-up's 13 px snapped to the scale). No tags.
- **"Already added"** (`excludeIds`): a neutral `Badge` at the row's end; the row stays selectable and `onSelect(exercise, { isAlreadyAdded: true })` lets the session jump to it. `SpokenComma`s (zero-size text, E10-T02) keep the option's accessible name readable ("Bench press, Barbell, Already added").
- **Create “{query}”**: the Combobox's sticky dashed option, shown once results for a query of 2+ characters arrived and none has `isExactMatch` (any language's name equals the query ignoring case, accents and spacing); `onCreate(trimmedQuery)` opens the create form (E06-T04); the picker closes.
- **Empty:** "No exercises found" / "Pratimų nerasta" above the create option.
- **Deviation:** the mock-up draws a 620 px bottom sheet with a drag handle; the picker keeps the Combobox's full-height sheet below 1024 px (E02-T04), so the field and results stay above the on-screen keyboard.
- Checked at 390 px (EN light, dark) and 360 px (LT light, dark), and 1280 px (popover; EN light, LT dark): suggestions, search with highlight, create, exact match without create, "Already added" (also "Jau pridėtas"), keyboard only (Enter picks, focus returns to the trigger, Enter reopens); no horizontal scroll, no console errors.

### Machine picker and rename dialog (E06-T06)

No artboard of its own: the create-exercise mock-up shows **Machine** as a field, so `MachinePicker` (`resources/js/features/exercises/components/`) is the Combobox field (E02-T04) in single mode inside a FormField:

- **Field:** "Machine" / "Treniruoklis"; "Choose a machine" / "Pasirinkite treniruoklį" while empty, else the machine's name in the reader's language ("Hanteliai" in LT, "Dumbbells" in EN).
- **Before typing:** "Common machines" / "Dažni treniruokliai": the 8 machines most catalog exercises use. One character keeps this list (search starts at 2).
- **Results:** ranked by the server in both languages, labels only (no second line), the match in a `<mark>`; "No machines found" / "Treniruoklių nerasta".
- **Create “{query}”:** the Combobox's dashed option while no result's name in any language equals the query; one tap creates the machine and selects it (the field shows it when the server answers). If the name exists ("smith machine"), that machine is selected and a toast says "“Smith machine” already exists, so it’s selected". A failure keeps the field as it was and shows a toast ("Couldn’t add the machine. Try again.", or "Use 2 to 60 characters." for a name over 60).
- **Rename machine** (`RenameMachineDialog`, for the library page's own machines): the Dialog with the title, one **Name** field starting with the current name and focused, then **Save** (primary, spinner while saving) and **Cancel**. Errors show under the field with the destructive ring: "Use 2 to 60 characters." (checked before sending), "A machine with this name already exists.", "You can only rename machines you added.", or "Couldn’t rename the machine. Try again."; it stays open. Success closes it and toasts "Renamed to “{name}”".
- Checked on `/dev/ui` (English only there) at 360 px (light, dark), 390 px (light) and 1280 px (light, dark; popover): suggestions, "hantel" → Dumbbells, "smith" → Smith machine, create selects, the rename dialog's FORBIDDEN error; no horizontal scroll; the only console message is the browser's log of that intended 403.

### Exercise form and details (E06-T04)

From the canvas's "Create exercise" artboard (`CreateExercise.dc.html`: back arrow + "New exercise", Name, Machine field, "Tags · suggested from the name" with removable chips and a dashed **+ Tag** pill, muted **+ Add description**, full-width **Create and add to session** at the bottom). Components in `resources/js/features/exercises/components/`:

- **Frame** (`ExerciseScreen`): below 1024 px the full-height Sheet (`size="full"`, like the picker it comes from; the × stays in the corner), from 1024 px a Dialog (max 512 px). Header: 44 px ghost back arrow ("Back to search" / "Atgal į paiešką") and the title, 18 px semibold on phones (the mock-up's 17 px snapped to the scale), 20 px in the dialog. Opens with focus in the Name field.
- **Form** (`ExerciseForm`): fields 28 px apart (`gap-7`), labels muted 14 px, 10 px above the control, as the mock-up.
  - **Name / Pavadinimas**: the Input, pre-filled with the picker's query. Errors under it in destructive 14 px with the field's destructive ring: "Enter the exercise’s name." / "Įveskite pratimo pavadinimą." (blank) and "Use 2 to 80 characters." / "Naudokite nuo 2 iki 80 simbolių."; focus moves to it.
  - **Machine / Treniruoklis**: the MachinePicker (E06-T06); once one is chosen a 44 px ghost × ("Remove machine {name}") sits to its right.
  - **Duplicate warning**: while the name (any language, case, accents, spacing) exists on the chosen machine, a `bg-surface` box with a border, radius 14, under the machine: "This exercise already exists." / "Toks pratimas jau yra." and a secondary small **Use existing** / **Naudoti esamą** (only where an existing exercise can be used, i.e. from the picker). Checked 400 ms after typing stops and again by the server on save (CONFLICT shows the same box). `role="status"`, so it is announced; **Create** moves focus to it instead of saving.
  - **Tags**: heading "Tags · suggested from the name" / "Žymos · pasiūlytos pagal pavadinimą" while auto tags follow the name and machine, "Tags" / "Žymos" once the user added or removed one (then suggestions stop). Chips are the Chip (40 px `bg-primary-soft`, × to remove); **+ Tag** / **+ Žyma** is a 40 px pill with a dashed `border-border` (the mock-up's), opening the Combobox over every tag not on the exercise (label, category muted under it: "Muscle group", "Movement", "Equipment"), searchable by label or slug. Hidden at 12 tags.
  - **Add description / Pridėti aprašymą**: ghost small button with a + icon, muted; opens the Textarea ("Description", at most 500 characters: "Use at most 500 characters.") and focuses it. Editing an exercise with a description opens it.
  - **Primary button**: `lg` (56 px) full width, sticky at the bottom of the sheet: **Create and add to session** / **Sukurti ir pridėti prie treniruotės** from a session, **Create** / **Sukurti** elsewhere, **Save** / **Išsaugoti** when editing; spinner while saving. Other save failures show above it ("You can only edit exercises you added.", "Check the fields and try again.", "Couldn’t save the exercise. Try again."). A toast confirms: "“{name}” created" / "Changes saved".
- **Details** (`ExerciseDetails` in `ExerciseDialog`): no artboard; the frame with the exercise's name as title, then a definition list: Machine ("No machine"), Tags (static Chips, "No tags"), Description (if any), and "Added by {name}" / "Part of the Gym Tracker catalog" in muted 14 px. **Edit** (secondary, pencil icon) only for the creator; it turns the same frame into the form ("Edit exercise", back arrow "Back to the exercise"); focus returns to Edit afterwards.
- **Flow** (`AddExercise`): picker → **Create “…”** → form; saving or **Use existing** closes it and the exercise is added; the back arrow reopens the search with the typed name; closing returns focus to the **Add exercise** trigger.
- **Deviations:** the mock-up pins the button over the bottom of a 390 × 844 frame; here it is sticky at the bottom of the scrolling sheet (same position when the form fits). The mock-up's tag chips are slugs ("legs"); they show the labels in the reader's language. The duplicate warning, the remove-machine ×, the details view and the edit mode aren't drawn: built from the existing tokens and components.
- Checked on `/dev/ui` at 390 px (EN light), 360 px (EN dark, LT light), 390 px (EN and LT dark) and 1280 px (EN light and dark, LT dark): create from the picker and added to the list, 1-character name error, "bench PRESS" on Barbell and "spaudimas GULINT" on Štanga → duplicate with **Use existing** (adds the seeded exercise), suggested tags and removing one, + Tag, description, back to search, details of a seeded exercise (no Edit) and of one's own (Edit → form → back); no horizontal scroll, no console errors.

### Exercise library and exercise page (E06-T07)

No artboard on the canvas (it has "Add exercise", "Create exercise", "Progress (exercise)" but no library), so both pages follow the app's page patterns: PageHeader, filled Input, Chips, rows like the buddy list, Card, EmptyState. Components in `resources/js/features/exercises/components/`.

- **Library** (`/{locale}/exercises`, page `ExerciseLibrary`, title "Exercises" / "Pratimai"): part of the **Progress** section (the nav item stays active, `NAV_ITEMS[].relatedSegments`), linked from the Progress page (secondary **Browse exercises** / **Peržiūrėti pratimus** under its empty state) and from the avatar menu (**Exercises** with a dumbbell, above Settings). No back arrow.
  - **Search** (`LibrarySearchField`): the 56 px Input with a 20 px muted search icon inside on the left, "Search exercises" / "Ieškoti pratimų"; searches 300 ms after typing once it has 2 characters.
  - **Filters** (`LibraryFilterBar`): a wrapping row of 40 px pills like the form's **+ Tag**: **+ Tag** / **+ Žyma** (the form's `TagPicker`, tags not chosen yet), **+ Machine** / **+ Treniruoklis** (`MachineFilterPicker`: the Combobox over machines exercises use) and the toggle **Only exercises I’ve done** / **Tik mano atlikti pratimai** (`aria-pressed`; dashed when off, `bg-primary-soft` with a check when on; `getFilterPillClassName`). What is chosen shows below as removable Chips in a list named "Active filters" ("Remove tag filter Legs", "Remove machine filter Barbell").
  - **Rows** (`LibraryExerciseList`): a list named "Exercises"; each row a link at least 64 px tall, divider between rows: name 16 px medium, machine and tags (labels joined by " · ", one line, truncated) muted 14 px, a muted chevron. `content-visibility: auto` with a 72 px intrinsic size keeps hundreds of rows cheap (no virtualized list). A visually hidden status says how many are shown.
  - **More**: the next 30 load as the end comes within 800 px; a secondary **Load more** / **Rodyti daugiau** (spinner while loading) sits under the list while more exist, for keyboard and screen readers.
  - **Empty**: the EmptyState with a dumbbell: "No exercises match. Try another search or fewer filters." + secondary **Clear filters**; with only "Only exercises I’ve done" on: "Exercises you log in sessions will show up here." (no button).
- **Exercise page** (`/{locale}/exercises/{id}`, page `ExerciseDetail`, the exercise's name as title, back arrow to the library):
  - A Card with `ExerciseDetails` (machine, tags, description, "Added by {name}" / "Part of the Gym Tracker catalog"). A machine the user created has a small ghost **Rename** / **Pervadinti** beside it (`RenameMachineDialog`).
  - For the creator, under the details: secondary **Edit** (pencil; opens the exercise form in `ExerciseScreen`, "Edit exercise") and secondary **Delete** in destructive text (trash). Delete asks first: alertdialog "Delete exercise?" / "Ištrinti pratimą?", "“{name}” will be removed from the catalog for everyone. This can’t be undone.", **Cancel** / **Delete** (destructive). Then a toast "“{name}” deleted" and the library. An exercise a session uses: Delete disabled, described by the muted 14 px note "Can’t delete: used in sessions" / "Negalima ištrinti: naudojamas treniruotėse" (also shown, with focus, when the server refuses).
  - A second Card, region "My last attempt" / "Mano paskutinis kartas" (16 px semibold heading): since E08-T03 the session's date and the user's sets, 16 px `text-foreground` with tabular numbers, "December 10 · 60×8, 60×8, 57.5×7" / "gruodžio 10 d. · 60×8, 60×8, 57,5×7" (`recentDate`: no year in the current year, the long date otherwise; `formatSetList`), and their note then, muted 14 px "Note: Seat 4" / "Pastaba: Seat 4" (line breaks kept). Never done: "You haven’t done this exercise yet." muted. With an attempt, a secondary **View my progress** / **Peržiūrėti mano pažangą** (`ChartLine`) below it (E09-T03).
- **Deviations:** no design exists. "Created by … or Gym Tracker" keeps T04's "Part of the Gym Tracker catalog". The last attempt's date has the month spelled out ("December 10", not the epic's "Dec 10": Lithuanian's short month is numeric, "12-10"); weights have no "kg" (the lifter's "60×8" shorthand, as E08-T05's "Last time" line) and no link to the session (the user may have left it).
- Checked at 360 px (LT light), 390 px (EN light and dark) and 1280 px (EN light, LT dark): library, legs + barbell filter, search, Back from an exercise restoring the search and chips, "only done" empty state, an exercise of one's own (Rename, Edit, Delete → confirm → library with toast), a used one (Delete disabled with the note), the last attempt (with a temporary stand-in for `exercise_usage`), Progress's link; no horizontal scroll, no console errors. E08-T03: the last attempt card with sets and a note checked at 390 px (EN light, dark), 360 px (LT light, dark) and 1280 px (EN light, LT dark); no horizontal scroll, no console errors.

### New session and session page (E07-T02)

From the canvas's "New session" artboard (`NewSession.dc.html`: title row, **When** "Now · Tuesday 18:05" with a chevron, **Who's coming** as 44 px pill toggles with a 26 px avatar, a muted "+ Add title or location", **Start now** 56 px primary and **Plan for later** as a text button at the bottom). Components in `resources/js/features/sessions/components/`; page `SessionNew` at `/{locale}/sessions/new`.

- **Entry points:** the Sessions page header's round 44 px primary **+** ("New session" / "Nauja treniruotė", `NewSessionButton`, like the Buddies page's), Home's primary `lg` **Start session** / **Pradėti treniruotę** (full width on phones; since E07-T07 only while there is no active session, see [Home](#home-e07-t07)), and each buddy row (`?buddy={id}`).
- **Header:** `PageHeader` "New session" with the back arrow to Sessions.
- **Active session warning** (`ActiveSessionWarning`, only while the user is in an active session): a `bg-surface` box with a border, radius 14, "You have an active session. Continue it instead?" / "Turite vykstančią treniruotę. Gal tęsti ją?", the session's title muted below, and a secondary `sm` **Continue** / **Tęsti** to it. It warns, nothing is blocked.
- **When** (`WhenField`): a 56 px `bg-surface` button "Now · Friday 19:09" / "Dabar · 19:09, penktadienis" (the `weekdayTime` format preset; the Lithuanian order is CLDR's) with a muted chevron, named "When Now · …" and following the clock. Tapping it turns it into the browser's `datetime-local` Input (focused, the native picker opened where the browser allows) with a ghost **Use now** / **Dabar** below to go back.
- **Who's coming** (`BuddyPicker`): only the user's buddies, in the buddy list's order, as toggle buttons (`aria-pressed`): 44 px pill, 1 px `border-border`, 26 px avatar, 14 px name; pressed = `border-primary` + `bg-primary-soft`, as on the mock-up. Over 8 buddies a search Input ("Search buddies", "Search by name") filters by name, ignoring case and accents, with a polite "No buddies match “…”." line. No buddies: "No buddies yet. You can still train solo." and a ghost **Find buddies** link.
- **Add title or location**: the exercise form's muted ghost `sm` button with a +; it opens **Title** (placeholder = the generated title, "Tuesday session" / "Antradienio treniruotė", for the picked weekday) and **Location** (free text) with "Recent locations" as 44 px outlined pills that fill the field (up to 5, most recent first). Both at most 80 characters (`maxLength`).
- **Buttons:** **Start now** / **Pradėti dabar** (primary `lg`, full width) always starts an active session now; **Plan for later** / **Suplanuoti vėliau** (ghost, full width) opens the picker at the next full hour while the time is still "now", else plans at the picked time; a time not in the future shows "Choose a time in the future to plan for later." under the field. Each shows the spinner while saving ("Saving the session"). Other failures: "Couldn’t save the session. Try again." (or the `errors.*` text) as an alert above the buttons; a buddy removed meanwhile: toast "Someone you chose is no longer your buddy. The list is up to date now." and the buddy list reloads.
- **Session page** (`Session`, `/{locale}/sessions/{id}`, minimal until E07-T05, which replaced it; see [Session page](#session-page-e07-t05)): `PageHeader` with the title (own, else the generated one; the server title uses the same key and the reader's time zone) and the back arrow to Sessions, a status `Badge` ("Planned", "Active" in primary, "Completed", "Cancelled") with the start or planned time and location muted, "Participants" rows (40 px avatar, name, muted "Organizer" / "Invited" / "Joined" / "Declined" / "Left" / "Removed"), then an EmptyState "Exercises and sets will appear here.".
- **Deviations:** the mock-up's × close becomes the app's back arrow (the form is a page in the shell, not a modal). The buttons sit at the end of the form instead of pinned over the bottom of the frame, so they stay above the bottom navigation. Title / location are not on the canvas; they use the Input and the library's pill style.
- Checked at 390 px (EN light and dark), 360 px (LT light and dark) and 1280 px (EN light, LT dark): defaults, buddy pre-selected from the buddy list, search, details open with recent locations, the past-time error, Start now from a buddy row landing on the session page, Plan for later with a buddy and a location; no horizontal scroll, no console errors.

### Sessions page (E07-T03)

From the canvas's "Sessions" artboard (`Sessions.dc.html`: title with the round **+**, underline tabs "Upcoming / Invitations · 2 / History", plain rows with a 48 px day column, title, one muted line and a trailing label). Page `Sessions` at `/{locale}/sessions`; components in `resources/js/features/sessions/components/` (`SessionsTabs`, `SessionList`, `SessionHistoryList`, `SessionRow`, `useSessionRowText`).

- **Header:** `PageHeader` "Sessions" / "Treniruotės" with `NewSessionButton` (E07-T02).
- **Tabs** (`Tabs`, list named "Session lists" / "Treniruočių sąrašai"): **Upcoming** / **Artėjančios**, **Invitations** / **Kvietimai** with " · {count}" while invitations wait (no badge, nothing on the nav item), **History** / **Istorija**. The open tab is in the URL (`?tab=invitations`, `?tab=history`; Upcoming has none), rewritten in place (`router.replace`, no request, no new history entry), so reload, a shared link and Back from a session reopen it.
- **Row** (`SessionRow`, a link to the session, at least 72 px, divider between rows): a 56 px day column (12 px uppercase muted "Today" / "Šiandien" or the short weekday, over the day of the month 18 px semibold; hidden from screen readers, which hear the long date), title 16 px medium (own, else the generated one), one muted 14 px line and a 14 px medium trailing label. The time is when the session started, else when it's planned.
  - Upcoming: active sessions pinned first with **Continue** / **Tęsti** in `text-primary`, then planned ones soonest first; line "07:30 · with Jonas and Ona" / "07:30 · kartu: Jonas ir Ona", "solo" / "be draugų" when nobody else joined, "· 2 invited" / "· 2 pakviesti" while invitations are unanswered. More than 3 companions: "with Jonas, Ona, and 2 more" / "kartu: Jonas, Ona ir dar 2".
  - Invitations: "18:00 · Jonas invited you" / "18:00 · Jonas kviečia jus" (the link opens the session's preview), with **Decline** / **Accept** below it (E07-T04, see below; the mock-up's **Respond** label is gone).
  - History: completed and cancelled sessions, newest first. Since E09-T02 a row's line is "5 exercises · with Jonas" / "5 pratimai · kartu: Jonas" (the reader's own exercises; the time instead when they logged none) with a muted "2 PR" at the end when there are any, and a completed row opens the [session summary](#session-summary-e09-t02); a cancelled one opens the session. Cancelled rows have a muted title and day and a muted "Cancelled" / "Atšaukta" label. 20 at a time like the exercise library: the next page loads 800 px before the end, a secondary **Load more** / **Rodyti daugiau** stays for keyboard and screen readers, and a visually hidden status says how many are shown.
- **Empty states** (`EmptyState`, one secondary action each): Upcoming "No upcoming sessions. Start one now or plan one for later." + **New session**; Invitations "No invitations right now. When a buddy invites you to a session, it shows up here." + **Find buddies** (Buddies page); History "Sessions you finish will show up here." + **Start session**.
- **Deviations:** the day column is 56 px (not 48) so "ŠIANDIEN" fits; History's line was "time · who trained" until E09-T02. The day column shows no month, as on the mock-up, so History rows a month apart look alike at a glance (the long date is in the row's accessible name and tooltip); month headings could come with the calendar (E09-T05).
- Checked at 390 px (EN light: Upcoming, Continue → session; EN dark: Invitations), 360 px (LT dark: Upcoming; LT light: History) and 1280 px (EN dark: History, LT light: Upcoming): History scrolled from 20 to all 29 rows without duplicates, Back from a session reopens the History tab; no horizontal scroll, no console errors.

### Invitations and leaving a session (E07-T04)

The canvas has no artboard for answering an invitation; these follow the buddy request card (E05-T03), the remove-buddy confirmation (E05-T04) and the Session artboard's header ⋯ ("Session actions"). Components in `resources/js/features/sessions/components/` (`InvitationAnswerButtons`, `InvitationBanner`, `SessionActionsMenu`, `useSessionParticipation`; E07-T04's `LeaveSessionDialog` became a `ConfirmDialog` in E07-T05).

- **Invitations tab:** each row keeps its link and gets **Decline** / **Atmesti** (secondary) and **Accept** / **Priimti** (primary), small buttons side by side, below the link and aligned with the title (`pl-18`, at most 24 rem wide from `sm` up), never inside the link. The buttons name the session for screen readers ("Accept invitation to Leg day" / "Priimti kvietimą: Leg day"). Answering is optimistic: the row leaves the list and the tab's count at once, focus moves to the tab panel, a toast confirms ("You joined Leg day." / "Prisijungėte: Leg day.", "Invitation declined." / "Kvietimas atmestas."); on failure the row comes back with a toast ("This invitation is no longer open.", "This session has already ended or was cancelled.", or the generic error).
- **Session page, invitee:** a read-only preview (status, time, participants, no ⋯) under a banner in the request card's style (`bg-surface`, radius 18, padding 18): the owner's avatar and "Jonas invited you. Join?" / "Jonas jus pakvietė. Prisijungsite?", then **Decline** / **Accept** (the pressed one shows a spinner). Accept reloads the page as the member's view (focus moves to the content); Decline goes to the Invitations tab. No banner once the session is cancelled or completed.
- **Session page, participant who joined:** the header's ⋯ (ghost icon button, "Session actions" / "Treniruotės veiksmai") opens a menu with **Leave session** / **Palikti treniruotę** (destructive item, `LogOut` icon), confirmed by an `alertdialog` "Leave this session?" / "Palikti šią treniruotę?" ("You won't see Leg day any more. Sets you've already logged stay in your history.") with **Cancel** / **Leave** (destructive). Leaving goes to the Sessions page with a toast "You left Leg day."; cancelling returns focus to ⋯. The owner has no Leave (they cancel instead, E07-T05).
- **Participants:** the owner sees every row with its status (Organizer, Joined, Invited, Declined, Left, Removed); everyone else sees only who joined or is still invited.
- Checked at 390 px (EN light: Invitations, invitee preview, Leave menu, accept / decline / leave flows), 360 px (LT dark: Invitations, preview, Leave dialog) and 1280 px (EN dark: Invitations; EN light: preview; LT light: owner's participant statuses); no horizontal scroll, no console errors.

### Session page (E07-T05)

From the canvas's "Session" (`Session.dc.html`: 44 px back arrow, title 17 px semibold over "Active · 42 min" 13 px in primary, ⋯ "Session actions" on the right) and "Session · desktop" (`DesktopSession.dc.html`: title 30 px, "**Active · 42 min** · with Jonas and Ona" 15 px muted under it, an outlined **Complete session** button on the right). Page `Session`; components in `resources/js/features/sessions/components/` (`SessionControls`, `SessionActionsMenu`, `SessionDetailsSheet`, `EditSessionSheet`, `InviteBuddiesSheet`, `SessionOverview`, hooks `useSessionTime`, `useSessionManagement`, `useCompanionsText`); `ConfirmDialog` in `components/ui`.

- **Header** (`PageHeader` with its new `subtitle`): the title (own, else generated), under it the status line, 14 px (16 px from 1024 px): "Planned · Tuesday 18:00" / "Suplanuota · 18:00, antradienis", "**Active · 42 min**" / "**Vyksta · 42 min.**" (medium, `text-primary`, counting from the start, following the clock every 30 s), "Completed · 1 h 5 min" (how long it took), "Cancelled". From 1024 px it adds " · with Jonas and Ona" (accepted participants other than the reader; "kartu: Jonas ir Ona"). The page renders only in the browser (no SSR), so the ticking time has nothing to mismatch.
- **Member controls** (`SessionControls`, accepted members only; an invitee's preview has none): from 1024 px a secondary **Complete session** / **Baigti treniruotę** button while the session is active (the mock-up's outlined button), then the ⋯ menu (`SessionActionsMenu`, items in this order, destructive ones last after a divider): **Start session** (planned), **Complete session** (active), **Reopen session** / **Vėl atidaryti treniruotę** (completed, only inside the 7-day edit window, `canReopen` from the server), **Participants and details** / **Dalyviai ir informacija**; owner only: **Edit details** / **Redaguoti informaciją** (not once cancelled), **Invite buddies** / **Pakviesti draugų** and **Cancel session** / **Atšaukti treniruotę** (planned or active); everyone else: **Leave session**. Icons: `Play`, `CircleCheck`, `RotateCcw`, `Users`, `Pencil`, `UserPlus`, `Ban`, `LogOut` (20 px, 1.5 stroke).
- **Below the header:** planned → an `EmptyState` "Start the session when you’re ready to log exercises." with a primary **Start session** (spinner while starting) — the screen's main action; active / completed → "Exercises and sets will appear here." (E08's logging area replaces it). On phones **Complete** lives in the ⋯ menu, as on the mock-up.
- **Complete** asks first (`alertdialog`, `ConfirmDialog` with a primary confirm): "Complete this session?" / "Baigti šią treniruotę?", "Everyone in it will see it as completed. You can reopen it within 7 days.", then a 16 px medium summary of what everyone logged, "5 exercises · 42 sets" (or "No sets logged yet."), **Keep training** / **Complete**. Then a toast "Session completed." and the [session summary](#session-summary-e09-t02) in this page's place; while a set or note isn't saved the page stays and reloads as completed instead. A completed session has a secondary **View summary** / **Peržiūrėti santrauką** (`ChartLine`) above its exercises.
- **Cancel session** (owner): "Cancel this session?" / "Atšaukti šią treniruotę?" ("Everyone in it will see it as cancelled, and it can’t be changed any more."), **Keep session** / **Neatšaukti** and the destructive **Cancel session**. **Start** and **Reopen** need no confirmation. Each change confirms with a toast ("Session started.", "Session reopened.", "Session cancelled.") and reloads the page, moving focus to the content.
- **Cancelled:** a `bg-surface` banner (radius 18, padding 18, 16 px medium) "This session was cancelled. It can’t be changed any more." / "Ši treniruotė atšaukta. Jos nebegalima keisti."; the menu only has **Participants and details**, with no remove or invite buttons.
- **Participants and details** (`SessionDetailsSheet`, bottom sheet / right panel): "When" / "Kada" and "Location" / "Vieta" as a two-column list, then "Participants" rows (as before: avatar, name, Organizer / Joined / Invited / Declined / Left / Removed). The owner (not cancelled) gets a 44 px ghost × beside each participant who is in or invited ("Remove Ona" / "Pašalinti: Ona"), confirmed by "Remove participant?" / "Pašalinti dalyvį?" ("Ona won’t see this session any more. Sets they’ve already logged stay in their history."; destructive **Remove**), toast "Ona was removed from the session." / "Pašalinta iš treniruotės: Ona."; and, while planned or active, a secondary full-width **Invite buddies**.
- **Edit details** (`EditSessionSheet`): the new session form's fields: **When** as the datetime input without **Use now** (planned sessions only; a time not in the future: "Choose a time in the future."), **Title** (placeholder: the generated title), **Location** with the recent locations (loaded when the sheet opens); primary `lg` **Save** / **Išsaugoti**, toast "Details saved.". A time is only sent when changed.
- **Invite buddies** (`InviteBuddiesSheet`): the buddy chips (`BuddyPicker`) without those already in or invited (someone who declined, left or was removed can be invited again); skeleton chips while the buddies load (`role="status"` "Loading your buddies"); primary `lg` **Invite** / **Pakviesti**, disabled until someone is chosen; toast "Invitation sent." / "2 invitations sent."; "All your buddies are already in this session or invited." when nobody is left.
- **Out of date:** a change that finds the session changed (completed or cancelled by someone else, the reader removed) says "This session changed meanwhile. The page is up to date now." / "Treniruotė ką tik pasikeitė. Puslapis atnaujintas." and reloads.
- **ConfirmDialog** (`components/ui/confirm-dialog.tsx`): the shared confirmation (title, description, optional content, `canConfirm` to check that content first and keep the dialog open, Enter in a field confirms, **Cancel** from `ui.cancel` or a `cancelLabel`, a destructive or primary confirm). The action runs once the dialog has closed; cancelling returns focus to `returnFocusRef` (⋯ when opened from the menu) or to what opened it. `RemoveBuddyDialog`, `DeleteExerciseDialog` and the session confirmations use it.
- **Deviations:** the mock-ups show the logging area (E08) and no details view; participants and location are in **Participants and details** on every width (the desktop header only names companions). The desktop **Complete session** is `secondary` (the token-based outline) rather than the mock-up's bare border.
- Checked at 390 px (EN light: active page, ⋯ menu, Complete dialog, details sheet, edit, invite, planned page, completed menu with Reopen; EN dark: a joined participant's menu, remove confirmation), 360 px (LT dark: active menu, invite sheet, cancelled page; LT light: cancel confirmation) and 1280 px (EN light: active with Complete session, cancelled; LT dark: active, complete dialog, details panel, edit panel; LT light: planned). Flows in the browser: edit title, invite a buddy, start, remove a participant, complete from the desktop button, reopen, cancel; no horizontal scroll, no console errors.

### Locked session (E07-T06)

The canvas has no locked state; it follows the Session page (E07-T05). A completed session more than 7 days old (D7) is locked: the server sends `isLocked`.

- **Status line:** "Locked · completed December 11, 2026" / "Užrakinta · baigta 2026 m. gruodžio 11 d." (muted, the long `date` preset in the display time zone) in place of "Completed · 1 h 5 min"; from 1024 px still followed by " · with Jonas and Ona". It may wrap to two lines on phones.
- **Controls:** the ⋯ menu only has **Participants and details**; its sheet shows when, where and who without remove or invite buttons. No **Reopen**, **Edit details** or **Leave session**. A cancelled session isn't "locked": it keeps its banner.
- **A write that comes too late** (the page was open across the 7-day boundary): toast "This session is locked for editing." / "Šios treniruotės nebegalima redaguoti." and the page reloads as locked.
- Checked at 390 px (EN light: status, menu; EN dark: details sheet), 360 px (LT dark: status and menu; LT light: details) and 1280 px (EN light, LT dark); no horizontal scroll, no console errors.

### Home (E07-T07)

From the canvas's "Home" (`Main.dc.html`) and "Home · desktop" (`DesktopHome.dc.html`). Page `Home`; components `ActiveSessionCard`, `UpNextSection`, `PendingSessionInvitationsLink` (`features/sessions/components/`), `OnboardingSteps` (`features/home/components/`), `PendingLink` (`components/common/page/`). Sections show only when relevant, in this order:

- **Active session** (`ActiveSessionCard`): `Card variant="soft"` (`bg-primary-soft`, radius 20, padding 20), a region named by the session's title: an 8 px `bg-primary` dot and "Active · 42 min" / "Vyksta · 42 min." (14 px medium `text-primary`, following the clock), the title (`h2`, 20 px semibold), "with Jonas and Ona" / "kartu: Jonas ir Ona" (16 px muted; nothing when solo) and a primary `lg` **Continue** / **Tęsti** (full width on phones; from 640 px on the right of the card, as on the desktop mock-up) to the session page. It is the page's first and largest action.
- **Start session** (no active session): the primary `lg` button in the card's place (full width on phones), to the new session form.
- **Onboarding** (`OnboardingSteps`, until the user has completed a session): a `Card` "Get started" / "Pradėkite" with "Three steps to your first workout together.", then three 52 px link rows: a 32 px numbered circle (`border-border`; a check on `bg-primary-soft` once done, with ", done" / ", atlikta" for screen readers), the step, a muted chevron. "Add a gym buddy" → Buddies with the Add-buddy sheet open (`?add=1`; closing the sheet drops the parameter), "Start your first session" and "Log your first set" → the active session, else the new session form.
- **Up next** (`UpNextSection`): a muted 14 px medium `h2` "Up next" / "Kita treniruotė" over one Sessions row (`SessionRow`, day column, title, "07:30 · with Rūta"), linking to the session's page.
- **Last session** / **Paskutinė treniruotė** (`LastSessionSection`, E09-T02): the same heading over the last completed session as History shows it ("5 exercises · with Jonas", "2 PR"), opening its summary.
- **Desktop only** (from 1024 px, E09-T05; phones are unchanged), between the active card and Up next, once a session has started: the month's **numbers** and the **activity heatmap** (both from the [progress overview](#progress-overview-e09-t05)), and the agenda **Next 7 days** / **Artimiausios 7 dienos** (`WeekAgendaSection`): today and the 6 days after it as Sessions rows, invitations among them ("18:30 · Jonas invited you"); empty: "Nothing planned." with **Plan a session**. The agenda is 280 px wide beside the heatmap from 1280 px, below it at 1024 px. Up next is hidden while the agenda has that session. **Last session** stays: the heatmap leads to its summary too, but doesn't say what was done.
- **Pending rows** (`PendingLink`, grouped at the bottom, 12 px apart): "2 session invitations" / "2 kvietimai į treniruotę" → Sessions › Invitations, "1 buddy request" → Buddies; each hidden at 0.
- **Deviations:** the header stays `PageHeader` "Home" (the mock-up's date line and "Hi, Lukas" aren't built); Up next reuses the Sessions row instead of the mock-up's `bg-surface` day tile and opens the session rather than Sessions; one pending row per kind.
- Checked at 390 px (EN light: active, Up next, pending rows; a new user), 360 px (LT dark: the same; a new user) and 1280 px (EN light, LT dark; a new user in EN dark); the onboarding link opened the Add-buddy sheet, Continue the session; no horizontal scroll, no console errors.

### Installed app (E10-T06)

- **Icon**: a sand dumbbell on a full olive tile, the landing page's mark inverted so that it stands out on a home screen. The maskable icon keeps the dumbbell inside the safe circle. The favicon is the same icon.
- **Splash screens** (iPhones, portrait): the mark centered on `--background`, light and dark. iOS picks one by the phone's theme, not by the one chosen in the app.
- After changing a token, the mark or the app's name, run `npm run web-app:images` and commit the files. The drawings are in `scripts/web-app/drawings.mts`.
- **Install hint** (`InstallHint`, `features/install-hint/components/`): the last card on Home, a region named "Open it like an app" / "Atidarykite kaip programėlę", with one sentence and a 44 px × (**Close** / **Uždaryti**). Where the browser offers to install, an outline **Install** / **Įdiegti** button opens its dialog; on iPhone and iPad two steps with icons say where Share and "Add to Home Screen" are. It is in the page's flow, so it covers nothing, and it appears at most once per user. After Close the focus goes to the page's content.
- Checked at 390 px (EN light, iPhone steps) and 360 px (LT dark, iPhone steps; EN dark and LT light, Install): clear of the bottom bar, no horizontal scroll. Not shown on desktop.

### Session exercises (E08-T02)

From the canvas's "Session" (`Session.dc.html`: 56 px rows with the name and a muted summary and a chevron, the open exercise's name as a 20 px heading, an outlined 50 px **Add exercise** with a + in a bar fixed above the bottom navigation) and "Session · desktop" (`DesktopSession.dc.html`). Components in `resources/js/features/logging/components/`: `SessionExerciseList`, `SessionExerciseItem`, `SessionExerciseCard`, `SessionExerciseDragHandle`.

- **List** (a `section` "Exercises" / "Pratimai", max 672 px): one card per exercise in the session's order, separated by `border-border` lines. Planned sessions keep **Start session** instead; cancelled and locked sessions show the list read-only (no bar, menus or handles). Empty: `EmptyState` with a dumbbell, "No exercises yet. Add the first one to start logging." / "Pratimų dar nėra. Pridėkite pirmąjį ir pradėkite registruoti." (read-only: "No exercises were logged in this session." / "Šioje treniruotėje pratimų neužregistruota.").
- **Card**: the header row is an `h2` holding a disclosure button (`aria-expanded`, controls the body region): collapsed, the name 16 px medium; open, 20 px semibold; the machine muted 14 px under it, a 18 px chevron that turns. Then the ⋯ (`SessionActionsMenu` with `label` "Actions for Bench press" / "Veiksmai: Bench press"). One card open at a time; opening scrolls it into view (smooth unless reduced motion; scroll margins keep it clear of the bar). The body is a placeholder ("Sets will appear here." / "Čia bus rodomos serijos.") until E08-T04's logging.
- **Menu**: **Move up** / **Perkelti aukštyn** and **Move down** / **Perkelti žemyn** (`ArrowUp`, `ArrowDown`; not at the ends), then after a divider the destructive **Remove exercise** / **Pašalinti pratimą** (`Trash2`). A move shows at once, is announced ("Squat moved to position 2 of 3." in a polite status) and reloads the list; a failure puts the server's order back.
- **Drag handle** (from 1024 px): a 44 px ghost `GripVertical` button left of the name, "Reorder Squat" / "Keisti eilę: Squat", described "Drag to move it, or use the up and down arrow keys."; pressing it lets the card be dragged (the browser's drag and drop): the dragged card is dimmed to 50 %, a 2 px `bg-primary` line marks where it lands; ↑ / ↓ on the focused handle move it too.
- **Remove**: without sets at once; with sets after "Remove exercise?" / "Pašalinti pratimą?" ("Bench press and its 2 sets will be removed for everyone in this session." / "Pratimas „Bench press“ ir 2 jo serijos bus pašalinti visiems šios treniruotės dalyviams.", `ConfirmDialog`, destructive **Remove**), then a toast "Bench press removed." and focus on the list. An exercise holding a former participant's sets can't be removed: a toast says "Bench press can’t be removed: someone who left this session logged sets in it."
- **Add exercise** (secondary, + icon; full width in the fixed bar on phones, after the list from 1024 px; spinner "Adding the exercise" while saving) opens `AddExercise` (picker with "Recently used", **Create “…”** → **Create and add to session**). The added exercise becomes the last card, open and scrolled to; picking one already in the session ("Already added") opens its card; if someone else added it meanwhile, "This session changed meanwhile…" and its card opens after the reload. Adding from "Recently used" is 2 taps (**Add exercise**, the exercise).
- **Out of date**: a refused change says why and reloads, as the session page does (`LOCKED`: "This session is locked for editing.").
- **Deviations:** collapsed cards show the machine instead of the mock-up's own result ("4 × 8 · 82.5 kg", E08-T04's summary) and have a ⋯ beside the chevron on every row (the mock-up draws none on collapsed rows), so Move / Remove don't need the card opened. **Move up / Move down** stay in the menu from 1024 px too (the single-pointer and keyboard alternative to dragging, WCAG 2.5.7). The desktop layout (exercise list on the left, participants' columns, **Add exercise** in the list) is E08-T04's; until then desktop shows the same list with drag handles. Toasts sit at their usual offset, so on phones they cover the Add exercise bar for 4 s.
- Checked at 390 px (EN light: empty, picker, added and opened, 7 exercises, "Already added" reopening its card, menu, move and reload; EN dark: open card, cancelled read-only), 360 px (LT dark: list, remove confirmation, removed) and 1280 px (EN light: handles, drag to the top, ↓ on the handle, order kept after reload; LT dark); no horizontal scroll, no console errors.

### Exercise card and set logging (E08-T04)

From the canvas's "Session" (`Session.dc.html`: participant chips, set rows "82.5 kg × 8" with a ×, the kg / reps steppers, a primary 56 px **Add set {n}**, collapsed rows with "4 × 8 · 82.5 kg" / "Not started" on the right) and "Session · desktop" (`DesktopSession.dc.html`: the exercise list on the left with the open one on `bg-primary-soft`, one `bg-surface` column per participant). Components in `resources/js/features/logging/components/`: `ExerciseLogging`, `ParticipantSwitcher`, `ParticipantSetLog`, `SetRow`, `AddSetForm`, `SetStepperFields`, `SessionExerciseMenu`, `SessionExerciseNav`, `DesktopExerciseLog`; state in `useSetLog`.

- **Collapsed card** (phones): the name (16 px medium) and, right-aligned before the chevron, the signed-in user's own result in muted 14 px `tabular-nums`: "4 × 8 · 82.5 kg" / "4 × 8 · 82,5 kg", "Nepradėta" / "Not started" (`formatSetSummary`). **Rule:** the number of sets × the reps (one value when all sets have it, else the range "6–8") · the heaviest set's weight; all sets at 0 kg leave the weight out ("3 × 12"). A set that failed to save doesn't count; one still saving does. The machine line under the name moved to the ⋯ menu.
- **Open card** (phones): the name as a 20 px heading, then (with more than one participant) the **participant chips** (`role="group"` "Logging for" / "Kam registruojama": 44 px pills, 26 px avatar + name, chosen = `border-foreground` + semibold, `aria-pressed`; the signed-in user first and chosen at first; the choice stays when another card opens), the chosen participant's result (muted 14 px), their sets and the Add set row. Switching shows their sets and steppers at once (no request).
- **Set rows** (an `ol` "Sets: Jonas"): the number (14 px muted, 20 px column), the values 18 px medium "82.5 kg × 8" (`format.weight`), a 44 px ghost × "Delete set 2" / "Ištrinti seriją Nr. 2". Tapping the values ("Edit set 2: 82.5 kg × 8") edits inline: the same two steppers, a primary sm **Save** and ghost **Cancel** (Esc cancels; focus goes to the first stepper, then back to the values; the form scrolls clear of the Add exercise bar). Deleting or discarding a set moves focus to the next one, else the previous, else **Add set** (E10-T02).
- **Add set row**: "Weight, kg" / "Svoris, kg" and "Reps" / "Kartojimai" steppers side by side (stacked when the container is under 17 rem: narrow desktop columns), then the primary `lg` **✓ Add set 3** / **Pridėti seriją Nr. 3** (full width; `md` in desktop columns). The steppers start at the previous set (E08-T05: the last attempt); none: "—" kg and 10 reps, and Add then says "Enter the weight (0 for bodyweight)." under the weight (destructive ring) and moves focus there. Logging the same set again is **1 tap**, a heavier one 2 (+, Add). Each add vibrates 10 ms where supported and is announced ("Set 3 added: 82.5 kg × 8"); the row scrolls back into view as the list grows.
- **One-handed (phones)**: opening a card scrolls its bottom (the Add set row) to just above the **Add exercise** bar (`block: "end"`), so the steppers and Add sit in the lower half: measured at 360 × 640, steppers from y = 323 and Add at y = 391; at 390 × 844, 527 and 595.
- **Saving and failures**: a change shows at once; a set being saved is muted (its values button `aria-disabled`, "… Saving…" in its name). One that couldn't be saved stays with "Not saved." / "Neišsaugota." (destructive 14 px medium) and a ghost **Retry** / **Bandyti dar kartą** under its values, and its × discards the change; toast "Couldn’t save the set. Tap Retry to try again.". A failed delete puts the set back with a toast "Couldn’t delete the set." and **Retry**. A change refused because the page is out of date (locked, cancelled, removed) says so and reloads, as elsewhere on the page.
- **⋯ menu** (`SessionExerciseMenu`, the shared `SessionActionsMenu` with its new `details`): "Machine: Barbell" / "Treniruoklis: …" and "Tags: Chest, Push" / "Žymos: …" as muted 14 px labels, a divider, then Move up / Move down / Remove exercise. Read-only sessions keep a menu with the details only (when there are any).
- **Desktop (≥ 1024 px)**: a 240 px `nav` "Exercises" on the left: 44 px rows (`rounded-sm`, the open one `bg-primary-soft` semibold, `aria-current`) with the name and the short summary "4 × 8" (`formatSetCount`; "—" read as "Not started"), each with the drag handle (E08-T02's drag and ↑ / ↓ moved here from the cards), then a ghost **+ Add exercise**. 40 px to the right, the chosen exercise (the first until one is picked): its name (20 px) with the ⋯ menu, then a grid of participant columns (`auto-fill, minmax(13rem, 1fr)`, gap 20 px; `bg-surface`, radius 18, padding 20): avatar + name (16 px semibold `h3`), their result, sets, and their own Add set row (steppers on `bg-background`), so any participant's set is added without switching.
- **Read-only** (cancelled, locked): the same views without the Add set rows, ×, edit or Add exercise.
- **Deviations:** the participant switcher is the mock-up's chip row, not the core components table's SegmentedControl (chips fit avatars and wrap for 3+ people). Desktop columns use the NumberSteppers rather than the mock-up's plain 44 px kg / reps inputs and a ✓ icon button (one control for both layouts, ±2.5 kg on desktop too, the epic's "kg/reps inputs and add button"); with three participants at 1280 px the steppers stack in each column. Delete is the mock-up's × on each row (the epic's "swipe or menu"); no swipe. The expanded card repeats the chosen participant's result under the chips (the epic's "other participants' summaries appear when their chip is selected"). The "Last time" line (E08-T05, below) and PR badge (E08-T08) are separate; the mock-up's "Set a weight first" toast is the inline weight message.
- Checked at 390 px (EN light: list with summaries, open card, add, other participant, inline edit; offline add → Not saved → Retry → saved, kept after reload; delete kept after reload; EN dark), 360 × 640 (LT light and dark: open card, add, switch, inline edit) and 1280 px (EN light: three columns, add in Jonas's column, missing weight message, switching exercise; LT dark); no horizontal scroll, no console errors.

### Last attempt and Copy all (E08-T05)

From the canvas's "Session" (the muted line "Last time  30×10 · 30×9 · 27.5×8" / "First time — no history yet" between the chips and the sets) and "Session · desktop" (the same line in each column, "First time"). Components in `resources/js/features/logging/components/`: `LastAttemptLine`, `useLastAttempts`, `useCopyLastAttemptItems`.

- **Reference line** (under the chosen participant's result on phones; in every desktop column): muted 14 px `tabular-nums`, "*Last time* 60×8 · 60×8 · 57.5×7" / "*Praėjusį kartą* 60×8 · 60×8 · 57,5×7": the label in italics, the sets in the lifter's shorthand (`format.weightValue`, no unit) joined with " · ", a 16 px chevron. It is a `<details>` (44 px summary, focus ring): opened, muted 14 px lines "Done on December 14" / "Atlikta gruodžio 14 d." (`recentDate`) and (E08-T06 moved the note into the line itself, see below), when the reader was in that session, a 44 px underlined foreground link **Open that session** / **Atidaryti tą treniruotę** to its page. Never done: italic "First time" / "Pirmas kartas". While loading the line keeps its height (empty, "Loading last time…" for screen readers); if it couldn't load there is no line.
- **Never mistaken for logged sets**: logged sets are 18 px medium foreground rows "60 kg × 8" with a number and a ×; the reference is one muted 14 px line, italic label, no unit, no row lines.
- **Pre-filled Add set row**: set N starts at last time's set N; past last time's sets (or without them), at the participant's previous set here; without either, "—" kg and 10 reps. Logging last time's sets again is one tap per set.
- **Copy all** (⋯ menu, first item, `Copy` icon): "Copy all from last time" / "Kopijuoti visas praėjusio karto serijas" when logging alone, else "Copy last time: Jonas" / "Kopijuoti praėjusį kartą: Jonas" (phones: the chosen participant; desktop: one per column). Offered only while that participant has no sets of the exercise and has a last attempt. The sets appear at once (saving), then a toast "3 sets copied from last time." / "Nukopijuotos 3 serijos iš praėjusio karto."; they edit and delete like any set; if saving fails they show "Not saved." with Retry (which resends the failed ones together, in order).
- **Deviations:** the mock-up's line is plain text; ours opens (chevron) to the date, note and link (the epic's "details/tooltip"). "First time" on phones too (the phone mock-up's "First time — no history yet" repeats what "First time" says). The 44 px line is a little taller than the mock-up's 14 px text.
- Checked at 390 px (EN light: open card, details with note and link, four sets pre-filled 60×8, 60×8, 57.5×7, 57.5×7, a buddy's solo last time without a link, Copy all for Doris, editing a copy, First time with "—", the link opening that session; EN dark), 360 px (LT light and dark) and 1280 px (EN light, LT dark: a line per column, "First time" in one); opening a card to a filled line and steppers took 15–24 ms; no horizontal scroll, no console errors.

### Notes (E08-T06)

No mock-up draws notes; they follow the "Last time" line (muted 14 px, italic label). Components in `resources/js/features/logging/components/`: `ParticipantNote`, `NoteEditor`, `useNoteLog`, `useNoteItems`.

- **Add note** / **Pridėti pastabą** (`NotebookPen`) in the exercise's ⋯ menu after Copy all: "Add note: Jonas" / "Pridėti pastabą: Jonas" with several participants (phones: the chosen one; desktop: one per column), **Edit note** / **Redaguoti pastabą** once there is one. It opens the card and the participant's note field, focused (the menu doesn't send focus back to ⋯).
- **Field** (between the sets and the Add set row): label "Note for Jonas" / "Pastaba: Jonas" (14 px), the core `Textarea` (3 rows, `bg-surface`; `bg-background` on a desktop column, like the steppers), then a 44 px row: the status ("Saving…" / "Saugoma…", "Saved" / "Išsaugota", muted 14 px, a polite live region; failed: terracotta "Not saved." / "Neišsaugota." + ghost **Retry**), the counter from 800 characters ("812 / 1000", foreground 14 px tabular, terracotta medium at 1000) and a ghost sm **Done** / **Baigti** (Esc too). It saves 800 ms after typing stops, on blur, on closing and when the page is hidden or left; at most 1000 characters (more isn't taken, pastes are cut).
- **Line** (closed, with a note): "*Note* Seat 4" / "*Pastaba* Seat 4", muted 14 px, one line truncated, a 44 px button ("Edit Jonas’s note: Seat 4") that opens the field; the 26 px avatar of whoever saved it last at the right when that wasn't the participant ("Saved by Rūta." for screen readers). Read-only sessions show the whole note as text (line breaks kept), no button.
- **Last note** in the reference line: "*Last time* 60×8 · 60×8 · 57.5×7" then "*Last note* Seat 4" / "*Paskutinė pastaba* Seat 4" under it, one line (truncated) until the line is opened, then all of it; the details keep the date and the link.
- **Deviations:** the epic's "Saving…" / "Saved" status, counter and Done row are ours (nothing in the mock-ups); the field stays open after blur (it closes with Done, Esc, or the card / participant changing) so the status is seen.
- Checked at 390 px (EN light: Last note, menu, field focused, Saved after 800 ms, the line with a buddy's avatar, counter at 850 and at the 1000 limit; EN dark), 360 × 640 (LT light and dark) and 1280 px (EN light, LT dark: a menu item per column, field in a column); leaving by URL, by the Back link and by closing the tab each saved the note; no horizontal scroll, no console errors.

### Live sync (E08-T07)

No mock-up draws presence, the offline state or who logged a set; they follow the muted 14 px lines. Components: `SessionSyncStatus` and `useSessionSync` (`features/sessions/components/`), `SetRow` (`features/logging/components/`).

- **Here now** / **Dabar čia**: at the top of the session's content, muted 14 px label and an `AvatarStack` of the other accepted members who have the session open (not yourself; nothing when you're alone). Hidden while offline.
- **Offline pill**: "Offline – changes will sync" / "Nėra ryšio – pakeitimai bus sinchronizuoti", `bg-surface`, `WifiOff` 16 px, muted 14 px, only while the browser is offline or the socket is unavailable; announced from an always-present `sr-only` `role="status"` (the pill itself is `aria-hidden`). Back online, a set or note that says "Not saved." is sent again by itself, up to four times in 10 seconds (E10-T01); **Retry** stays for the rest.
- **Logged by**: a set typed by someone other than its participant shows that person's 26 px avatar before the ×, decorative, with "Logged by Rūta." / "Užregistravo: Rūta." for screen readers (like a note saved by someone else).
- **Deviations:** all three are ours (the epic asks for them; no mock-up). On desktop participant columns (1280 px) a set row with the avatar wraps sooner ("62.5 kg / × 8"); rows already wrapped there before T07.
- Checked at 390 px (EN light and dark, offline and back online), 360 × 640 (LT light and dark, offline dark) and 1280 px (EN light, LT dark); no horizontal scroll.

### Personal records (E08-T08)

From the canvas's "Session" (`Session.dc.html`: an ochre "PR" pill after a row's values, `--ochre-soft` fill and `--ochre-fg` text, 11 px semibold; the toast "New personal record: 62.5 kg" when a set beats last time's heaviest weight). Components: `SetRow` (`features/logging/components/`), `Badge`; rules in `resources/js/lib/metrics`.

- **Chip**: `Badge variant="warning-soft"` "PR" (both languages; 20 px, 12 px semibold, the new `--warning-soft` / `--warning-soft-foreground` tokens = the mock-up's ochre tint) right after the values ("62.5 kg × 8 PR"), before the recorder's avatar (E08-T07) and the ×. Decorative; the values button is named "Edit set 2: 62.5 kg × 8 Personal record." / "… Asmeninis rekordas.". No animation.
- **Which sets**: a set that beats the participant's best before this session *and* the sets before it here: a heavier weight, else a better estimated 1RM (≤ 12 reps); at 0 kg, more reps. Only the first of two equal record sets has it; the first time at an exercise never does. It shows while the set saves, goes as soon as it is edited below the record, and every member sees it after the live reload.
- **Toast**: the usual one, only on the phone that added the set, once the server saved it: "New personal record: 62.5 kg" / "Naujas asmeninis rekordas: 62,5 kg"; a better estimated 1RM "… 57.5 kg × 8", bodyweight "… 13 reps" / "… 13 kartojimų". None for edits, reloads or other members' sets.
- **Deviations:** the core components table said the PR badge is `warning` (the Ochre 300 fill, loud in dark mode); it uses the mock-up's softer tint instead (new tokens). The mock-up's chip sits at the row's right edge; here it follows the values (the right edge holds the recorder's avatar and the ×). On a 1280 px desktop column the chip sits beside the wrapped values.
- Checked at 390 px (EN light: add 62.5 kg → chip and toast; the other member's page shows the chip after the live reload, no toast; page reload keeps the chip, no toast; edits down remove it; EN dark), 360 × 640 (LT light with the toast, LT dark) and 1280 px (EN light, LT dark); no horizontal scroll, no console errors.

### Session summary (E09-T02)

Not on the canvas (Q13): built from the Session page, the Progress artboard's quiet numbers and the tokens. Page `SessionSummary` at `/{locale}/progress/session/{id}`, read-only; components in `features/progress/components/`. Progress is active in the navigation. One column, at most 672 px wide.

- **Header** (`PageHeader`): the session's title, back to Sessions (History, or Upcoming while it isn't finished), and "Summary · December 18" / "Santrauka · gruodžio 18 d." muted; a session that isn't completed says so between the two ("Summary · Active · …"). Under it an underlined 14 px **Open session** / **Atidaryti treniruotę** (44 px to tap).
- **Whose summary** (`ParticipantSwitcher`, the session page's chips, the reader first): only with more than one participant. It changes the URL (`?participant=`), so Back returns to the previous person.
- **Totals** (`SessionSummaryTotals`): one `bg-card` block, radius 20, 14 px muted labels over 18 px semibold tabular values. Phones: Duration and Volume, then Exercises, Sets and PRs; from 640 px all five in a row. A cancelled session's duration is "—"; an active one's follows the clock.
- **Exercises** (`SummaryExercise`): rows separated by `border-border`. The name is an 18 px semibold `h2` link (to the reader's own [progress](#exercise-progress-e09-t03) at it) with a chevron, and the ochre **PR** chip (`warning-soft`) when any of its sets was a record. Then label and value rows: **Top set** "62.5 kg × 8" with its change, **Sets** "62.5×8 · 57.5×7", **Volume**, **Last time** (muted: the sets, then the date, underlined and linked when the reader was in that session) and **Note** (line breaks kept). Bodyweight exercises show "10 reps" and **Total reps** instead of weight and volume.
- **Change** (`TopSetChange`): 14 px medium, a 16 px arrow and the value: "↑ 2.5 kg" in `text-primary`, "↓ 1 rep" in `text-destructive`, "= Same" muted; "First time" in muted italics as on the session page. Never color or arrow alone: screen readers hear "Up 2.5 kg from last time" / "Daugiau nei praėjusį kartą: 2,5 kg".
- **Empty** (`EmptyState`, `Dumbbell`): "You haven’t logged any sets in this session." / "{name} hasn’t …"; no totals, no button (Open session is above).
- Checked at 360 px (LT light and dark, EN light), 390 px (EN light and dark) and 1280 px (EN light, LT dark): both participants, Back, Complete → summary → session → Back, a long note, bodyweight, planned, active and cancelled sessions; no horizontal scroll, no console errors.

### Exercise progress (E09-T03)

From the canvas's `Progress.dc.html` (phone) and `DesktopProgress.dc.html`. Page `ExerciseProgress` at `/{locale}/progress/exercise/{id}`; components in `features/progress/components/`. Progress is active in the navigation.

- **Header** (`PageHeader`): back to Progress; the title is the exercise's name with a chevron, a button (`ExerciseSwitcher`) that opens the Combobox over "Exercises you’ve logged" / "Jūsų užregistruoti pratimai", the last done first, each with its machine; the exercise's machine muted 14 px below. On phones a ghost `CalendarRange` icon button opens the **time range** menu (`RangeMenu`): Last month, Last 3 / 6 months, Last year, All time (`menuitemradio`, ✓ on the current).
- **Headline** (`ProgressHeadline`): "Top weight · best" muted 14 px, the best 36 px semibold (proportional figures), then 14 px medium "+10 kg · +14% in 3 months" / "+10 kg · +14 % per 3 mėnesius" in `text-primary`; a decrease in `text-destructive`, "No change in 3 months" muted. All time: "… since June 22".
- **Chart** (`ProgressChart`, Recharts): 224 px tall, 320 px from 1024 px. One 2 px `--chart-1` line with 7 px round marks (4 px with over 40 sessions), solid `--border` grid lines, 12 px muted axis text: up to four dates ("Sep 25" / "09-25", months with their year from about ten months on) and four round values fitted to the data. **Personal records** are 13 px `--chart-4` diamonds with a 2 px `--background` ring, with the key "◆ Personal record" below. Sage and ochre are too close for some color-blind readers, so shape and size carry the difference.
- **Tooltip**: follows the pointer or finger with a vertical line: value (16 px semibold), date, sets, "Personal record". Pressing a mark opens that session's summary.
- **Metrics** (`MetricButtons`, `aria-pressed`): outlined 44 px buttons, the selected one with a `border-foreground` outline and semibold text. Phones: two columns under the chart. From 1024 px: pills above the headline, followed by the range as a pill ("Last 3 months" with a chevron).
- **Sessions** (`ProgressHistory`): rows with dividers, latest first, 10 at a time (**Show more** / **Rodyti daugiau** moves focus to the first new row). Date (with the ochre **PR** chip when it is a record in this metric), sets, and semibold at the end the top set, or for the other metrics their value, with the top set muted under the sets. Date, sets and value are columns from 1024 px. A session the user left is not a link.
- **Accessibility**: the chart is one image named by a summary ("Top weight, Last 3 months: from 72.5 kg to 82.5 kg over 12 sessions, best 82.5 kg. The sessions are listed below."); the list has the same values and links for the keyboard.
- **Empty** (`EmptyState`, `ChartLine`), in the chart's place: "Log this exercise again to see progress."; "No sessions with this exercise in this time range." / "Only one session …" with **Show all time**; "Est. 1RM needs a weighted set of 12 reps or fewer in at least two sessions." Never logged: "You haven’t logged this exercise yet. …" with **View exercise**, and no metrics or range.
- **Deviations:** the title is the detail pages' 18 / 24 px with a back arrow and the avatar menu, not the mock-up's bare 26 / 30 px name. The mock-up has no axis text, no range control on phones, round ochre dots for records, records on Volume and Total reps, and the key under the metrics. The desktop pills are 44 px, not 40.
- Checked at 360 px (LT light, EN dark), 390 px (EN light, LT dark) and 1280 px (EN light, LT dark): weighted, bodyweight and mixed exercises, every range, the tooltip and presses by touch and mouse, the switcher, Show more by keyboard, Back, reload; no horizontal scroll, no console errors.

### Progress overview (E09-T05)

Not on the canvas (Q12): built from desktop Home's numbers and heatmap (`DesktopHome.dc.html`), the Sessions rows and the exercise progress page's pills. Page `Progress` at `/{locale}/progress`; components in `features/progress/components/`.

- **Numbers** (`TrainingNumbers`, also on desktop Home): Sessions this month, Weekly streak / Be pertraukos ("6 weeks" / "6 savaitės") and Records this month: 14 px muted labels over semibold proportional figures, 24 px in three columns on phones (the word "weeks" 14 px), 30 px in a row from 1024 px. No cards.
- **Tabs** By exercise / Pagal pratimą and By session / Pagal treniruotę, in the URL (`?tab=sessions`) as on Sessions.
- **By exercise:** a row with the order as a pill menu (`ExerciseSortMenu`: Last done, Most improved, Name; `?sort=`; three segments don't fit 360 px in Lithuanian) and the pill link **Browse exercises** at its end. Then a plain list with dividers (`ExerciseOverviewList`), each row one link to the exercise's progress: name and machine, "82.5 kg × 8 December 18", the sparkline and the trend; four columns from 1024 px.
- **Sparkline:** 72 × 32 px SVG, a 2 px `--chart-1` line ending in an 8 px dot, evenly spaced sessions, the lowest and highest value at the edges. Hidden from screen readers.
- **Trend** (`ExerciseTrend`): 16 px arrow and percent, "↑ +14%" `text-primary`, "↓ -3%" `text-destructive`, "= Same" muted; "Up +14% over the last 8 sessions" for screen readers. Nothing after one session.
- **By session:** the heatmap, then the sessions as on History (20 at a time).
- **Activity heatmap** (`ActivityHeatmap`, also on desktop Home): a column per week from Monday, 53 weeks, the current one ending today. A square's radius is a quarter of its side. Empty days are `bg-surface`; training days `--heatmap-1..4`. Month names above the week with the 1st, weekday names every other row. Below: "71 training days" and the key "No session ▢ Less volume ▪▪▪▪ More".
  - Phones and tablets: 20 px squares, 4 px apart, each taking the gap too, so 24 px to tap; the weeks scroll sideways inside the heatmap, starting at today, and the weekday names stay. From 1024 px the weeks share the width.
  - **Pressing** a training day opens its session's summary (the session page while it is active). A day with several opens a popover with their titles and times.
  - **Never color alone:** each training day is named "December 17, 2026, 1 session, 4,250 kg volume"; the same shows in a tooltip for the mouse (empty days too) and the keyboard's focus.
  - **Keyboard:** one Tab stop, first the latest training day; ← ↑ the previous training day, → ↓ the next, Home and End the first and last.
- **Empty** (`EmptyState`, `ChartLine`), without numbers or tabs: "Your progress will appear here once you start training." with **Start session** and **Browse exercises**. With sessions but no sets, By exercise says "Log sets in a session to see each exercise’s progress here."
- Checked at 360 px (LT light, EN dark), 390 px (EN light, LT dark), 1024 px (LT light) and 1280 px (EN light, LT dark): both tabs, the orders, tooltip, popover, keyboard, Back, a new user; no horizontal scroll, no console errors.

### Progress tag filter (E09-T06)

Not on the canvas: the library's toggle pill and the overview's own type sizes. Between the numbers and the tabs of the progress overview, because it is for everything below it; components `TagFilter` and `TagFilterSummary`.

- **Label**, always there, says how tags combine: "Filter: exercises with any of the chosen tags" / "Filtras: pratimai su bet kuria pasirinkta žyma" (muted 14 px). It names the `role="group"`.
- **Chips:** toggle buttons (`aria-pressed`), 44 px pills with a solid `border-border`; on = `bg-primary-soft`, medium weight and a check, so never color alone. Only tags of the reader's exercises, plus any chosen one, in `TagSlug`'s order: muscle groups from head to toe, movements, equipment. Below 1024 px one row that scrolls sideways to the screen's edges and opens at the first chosen tag (Lithuanian labels are long: "Plačiausieji nugaros raumenys"); from 1024 px they wrap.
- **While something is chosen**, below the chips:
  - "6 exercises tagged Back or Legs" / "6 pratimai su žyma Nugara ar Kojos" (16 px medium, `role="status"`), which also names the chips out of sight, and **Clear filters** (secondary, small) at the end. Clearing moves the focus to the chips' group.
  - **Volume this month** / **Apimtis šį mėnesį**: the numbers' style, 24 px; a skeleton while the server answers. "Bodyweight sets have no volume." when only bodyweight exercises are left.
  - "Sessions, streak and records above are of all your training." (muted 14 px).
- **Heatmap:** volumes and steps are of the matching exercises. A training day without one is a hollow square (2 px `--heatmap-1` outline), still a link: "December 18, 2026, 1 session, no matching exercises"; a matching day is "…, 2,160 kg in matching exercises", or, only bodyweight, the lightest step and "matching exercises without volume". The key gains "Other exercises only" / "Tik kiti pratimai" and the count reads "23 of 71 training days". The tooltip wraps at 220 px.
- **Sessions** are those with a matching exercise; their rows still say what the whole session had. By session is at half opacity and `aria-busy` until the server answers.
- **Nothing matches** (only through a link): "You haven’t logged an exercise with these tags." / "No session has an exercise with these tags." with **Clear filters**.
- Checked at 360 px (LT light, EN dark), 390 px (EN light, LT dark) and 1280 px (EN light, LT dark): both tabs, no match, quick presses on a slow network, Back, keyboard; no horizontal scroll, no console errors.

## Iconography

`lucide-react`, 1.5 px stroke, 20 px default size, colored with `currentColor`.

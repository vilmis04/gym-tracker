# Design System

Visual reference: [UI mock-ups](ui-mockups.md) ([design canvas](https://claude.ai/artifact/FsPAXBmTkAVZ3SPNsBWqNS#page-dcb81aee8d83)), every screen in light and dark.

## Principles

- **Clean and minimal**: one primary action per screen, generous whitespace, no decorative noise. Secondary details and actions go behind a "⋯" menu or a collapsed row.
- **Earth tones and soft pastels**: muted, warm, natural. Nothing neon, saturated or flashy.
- **Calm feedback**: success and errors use muted sage and terracotta, never bright green or red.
- **Mobile-first**: thumb-reachable primary actions, 44 × 44 px min touch targets.
- **Accessible**: WCAG AA contrast (4.5:1 body text, 3:1 large text and UI) in both themes.

## Color tokens

Defined as CSS variables (HSL) in `globals.css` and mapped into Tailwind. Components use **semantic tokens only**: `npm run check:colors` (CI) fails on any hex/`rgb()`/`hsl()`/… literal in `src/` outside `src/app/globals.css`.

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
| `--destructive` | Terracotta 400 | Terracotta 400 (softened) |
| `--ring` | Moss 600 | Sage 300 |
| `--chart-1..5` | Sage 500, Dusty Blue 300, Mauve 300, Ochre 300, Clay 400 | lighter variants of the same |

### Final token values (E02-T01)

Defined once in [`src/app/globals.css`](../src/app/globals.css) as complete `hsl()` values under `:root` (light) and `.dark` (dark), and mapped to Tailwind utilities with `@theme inline` (`bg-<token>`, `text-<token>`, `border-<token>`, `ring-<token>`, `fill-<token>`, `stroke-<token>`, with opacity modifiers such as `bg-primary/80`). Tailwind's default palette (`red-500`, `gray-*`, `white`, `black`, …) is removed, so only tokens exist; `transparent` and `current` still work. Hex values are what the HSL values round to on screen.

`npm run check:contrast` reads these values from `globals.css` and checks the key pairs in both themes (text ≥ 4.5:1, which also covers large text; control borders, focus ring and chart series ≥ 3:1). Values that failed AA were changed in **lightness only** (same hue and saturation); they are marked *adjusted*.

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
| `--primary-soft` (`bg-primary-soft`) | `hsl(87.7 22.8% 91.8%)` `#EAEFE5` | `hsl(90 12.8% 18.4%)` `#2F3529` | **new**, from the mock-ups (active session card, selected chips); light *adjusted* from `#E3E9DC` so primary text on it is 4.5:1 |
| `--secondary` / `--secondary-foreground` | `hsl(32 36.6% 92%)` `#F2EBE3` (Clay 400 15% over Sand 50) / foreground | `hsl(33.8 14.8% 21.2%)` `#3E372E` (Clay 400 20% over Charcoal 950) / foreground | |
| `--accent` / `--accent-foreground` | `hsl(60 4.5% 91.4%)` `#EAEAE8` (Dusty Blue 300 20% over Sand 50) / foreground | `hsl(120 1% 19.4%)` `#313231` (15% over Charcoal 950) / foreground | the tint reads almost neutral grey |
| `--success` / `--success-foreground` | `hsl(87.9 19.2% 71.4%)` `#B7C4A8` Sage 300 / foreground | `hsl(95.6 12.7% 50.6%)` `#7E9171` Sage 500 / background | fills with their foreground text, not text colors |
| `--warning` / `--warning-foreground` | `hsl(40.7 52.5% 68.6%)` `#D9BE85` Ochre 300 / foreground | `hsl(40.7 52.5% 52%)` `#C59C44` Ochre darkened / background | fills, not text colors |
| `--destructive` / `--destructive-foreground` | `hsl(18.1 45.8% 42%)` `#9C583A` / Sand 50 | `hsl(18.1 45.8% 68%)` `#D39F88` / Charcoal 950 | light *adjusted*: Terracotta 400 (`#C8876B`) is 2.8:1 on Sand 50, too low for error text and button labels; dark is Terracotta lightened ("softened") |
| `--scrim` (`bg-scrim`) | `hsl(33.3 10.8% 16.3% / 0.36)` | `hsl(0 0% 0% / 0.6)` | **new**, overlay behind dialogs and sheets (mock-ups); use instead of `bg-black/50` |
| `--chart-1` | `hsl(95.6 12.7% 48%)` `#778A6B` Sage 500 *adjusted* | `hsl(87.9 19.2% 71.4%)` `#B7C4A8` Sage 300 | |
| `--chart-2` | `hsl(204 17% 52%)` `#708999` Dusty Blue *adjusted* | `hsl(204 17% 71.2%)` `#A9B8C2` Dusty Blue 300 | |
| `--chart-3` | `hsl(345.7 15.1% 55%)` `#9E7B83` Mauve *adjusted* | `hsl(345.7 15.1% 72.7%)` `#C4AFB4` Mauve 300 | |
| `--chart-4` | `hsl(40.7 52.5% 42%)` `#A37F33` Ochre *adjusted* | `hsl(40.7 52.5% 68.6%)` `#D9BE85` Ochre 300 | |
| `--chart-5` | `hsl(30 34.9% 48%)` `#A57A50` Clay *adjusted* | `hsl(30 34.9% 66.3%)` `#C7A98B` Clay 400 | |
| `--qr-background` / `--qr-foreground` (`bg-qr-background`, `fill-qr-foreground`) | Sand 50 / Bark 900 | same as light | **new** (E05-T05): the invite QR code's tile and modules, declared on `:root` only (like `--avatar-*`), so the code stays dark-on-light in the dark theme: many scanners can't read inverted codes. Checked at ≥ 4.5:1 (13.3:1) |

Decisions behind the values:

- **Chart colors in the light theme are darkened** so every series is ≥ 3:1 against the background and cards (WCAG 1.4.11, graphical objects). The 300 pastels are 1.9–2.8:1 on Sand 50; the mock-ups already darkened series 2 the same way. The dark theme uses the original pastels (the "lighter variants").
- **`--border` vs `--input`.** Dividers stay the soft Sand 200 / `#3A352F` from the mock-ups (1.3:1 / 1.4:1): they separate content but aren't needed to identify a control, so WCAG 1.4.11 doesn't apply, and 3:1 dividers would make the UI heavy. Any border that is the only thing showing a control's boundary (outlined button, checkbox, unfilled input) uses `border-input` (≥ 3:1). Filled inputs/steppers on `bg-surface` (as in the mock-ups) are identified by their label and fill.
- **Colors as `hsl()` values** (not bare `H S% L%` channels): Tailwind v4 builds opacity modifiers with `color-mix()`, so full values work everywhere and the contrast script can parse them directly.
- **Themes switch on a `.dark` class** (`@custom-variant dark`), set on `<html>` by next-themes (see [Themes](#themes-light--dark--system-e02-t02)).

**Adding or changing a token:** declare it under both `:root` and `.dark` in `src/app/globals.css` (aliases that point at other tokens go in the shared `:root, .dark` block), map it in `@theme inline` as `--color-<name>: var(--<name>)`, add a swatch to `src/app/(developer-tools)/dev/tokens/token-catalog.ts`, add any text/UI pair it forms to `scripts/contrast/contrast-pairs.mts`, run `npm run check:contrast`, and update the table above.

Preview every token in both themes at `/dev/tokens` (dev only, see README → Dev pages).

## Themes: light / dark / system (E02-T02)

Code: [`src/components/common/theme/`](../src/components/common/theme/).

- **Provider.** `ThemeProvider` wraps the app in the root layout: [next-themes](https://github.com/pacocoursey/next-themes) with `attribute="class"`, themes `light` / `dark` / `system`, default `system`, stored in local storage under `theme` (survives reloads and browser restarts, synced across tabs). `system` follows the OS setting live. Transitions are disabled for the moment of the switch, so the whole UI changes in one frame.
- **No flash.** next-themes renders an inline script that sets the `light`/`dark` class and `color-scheme` on `<html>` while the HTML is parsed, before the first paint and long before React hydrates. `<html>` has `suppressHydrationWarning` because of it (only that element's attributes are exempt). If a Content Security Policy is added later, the inline scripts need a nonce (next-themes takes a `nonce` prop).
- **Browser UI color.** `ThemeColorSync` keeps `<meta name="theme-color">` equal to the rendered page background. It reads the color from the page (`getComputedStyle(body).backgroundColor`, i.e. `--background`) instead of repeating the hex values, so `globals.css` stays the only place colors are defined and no `raw-color-allowed` exemption is needed. An inline script sets it before the first paint; afterwards a `MutationObserver` on the `<html>` class follows every change. Next's static `viewport.themeColor` was not used: it can only follow the OS (`media="(prefers-color-scheme: …)"`), not an explicit choice, and would duplicate the colors.
- **Toggle.** `ThemeToggle` is a segmented radio group (Light / Dark / System with lucide `Sun` / `Moon` / `Monitor`, 20 px, 1.5 stroke) inside a `fieldset` with the legend "Theme": Tab enters the group, the arrow keys change the theme, and screen readers announce the legend and the checked option. Pill shaped like the mock-ups' segmented person chips (options `rounded-full`, the frame 24 px so it stays a pill on one row and a rounded box when the options wrap, E04-T04; 44 px targets, `border-input` because the border shows the control's boundary); the checked option is `bg-primary-soft` + semibold, like the active desktop nav item. The mock-ups have no theme switch design, so this follows those patterns. Labels are the `common.theme` / `themeLight` / `themeDark` / `themeSystem` messages (next-intl, E03-T01); `THEME_PREFERENCE_OPTIONS` in `theme-preferences.ts` maps each choice to its message key and icon for the toggle and the avatar menu. The server can't know the stored theme, so no option is checked until hydration; the page itself is already in the right theme.
- **Where.** Landing page (`src/app/[locale]/(public)/page.tsx`, E04-T05) and sign-in page, `/dev/tokens`, the avatar menu (E02-T06) and the settings page (E04-T04).
- **Saving to `profiles.theme` (E04-T04).** `ThemeToggle` and `useThemePreference()` take an optional `onThemePreferenceChange(preference)` callback, called after the theme is applied locally. Signed-in pages (avatar menu, settings) pass `saveThemeToProfile`, which calls the `savePreferences` Server Action and shows "Saved" (see [Settings page](#settings-page-e04-t04)); after a sign-in `ApplySavedPreferences` applies `profiles.theme` with next-themes' `setTheme()` once per session. Values are the same strings as the `profiles.theme` column (`light` | `dark` | `system`, see [data model](data-model.md)).
- **Styling.** Components never check the theme in JS for colors: tokens switch with the class, and `dark:` utilities exist for the rare exception.

## Language: Lietuvių / English (E03-T02)

Code: [`src/components/common/language/`](../src/components/common/language/).

- **Switcher.** `LanguageSwitcher` is a `SegmentedControl` like `ThemeToggle` (legend `common.language`, "Language" / "Kalba"; no icons): Tab enters the group, the arrow keys switch, and the checked option is the current language. The options are the native names from `LOCALE_NATIVE_NAMES` ("Lietuvių", "English", never translated), each with its own `lang` attribute so screen readers pronounce it in that language. Unlike the theme, the language is known on the server (it is the URL), so the current one is checked in the prerendered HTML. The mock-ups have no design for it; it sits above the theme toggle on the landing page.
- **Avatar menu.** `AccountMenu` offers the same choices as `menuitemradio` items (a form control inside `role="menu"` would be unreachable by keyboard, see Layout → `AccountMenu`), with the same `lang` attributes.
- **Behaviour.** Both use `useLocaleSwitch()`: the same path **and query** open in the other locale (`/lt/sessions/123?tab=x` → `/en/sessions/123?tab=x`; next-intl's router from `src/lib/i18n/navigation.ts`), and the choice is saved in the `NEXT_LOCALE` cookie (one year), so `/` and paths without a locale open in it next time. The query is read from `window.location` when switching, not with `useSearchParams()`, so pages stay fully prerendered without a Suspense boundary. Picking the current language does nothing.
- **Saving to `profiles.locale` (E04-T04).** `LanguageSwitcher` and `useLocaleSwitch()` take an optional `onLocaleChange(locale)` callback, called after the switch starts (cookie written). Signed-in pages (avatar menu, settings) pass `saveLocaleToProfile` (the `savePreferences` Server Action + "Saved"); after a sign-in `ApplySavedPreferences` opens the same path in `profiles.locale` once per session (see [Settings page](#settings-page-e04-t04)).
- **Where.** Landing page (`src/app/[locale]/(public)/page.tsx`, E04-T05) and sign-in page, the avatar menu and the settings page (E04-T04).

## Typography

- Font: **Inter** (variable) via `next/font/google` with the `latin` and `latin-ext` subsets, self-hosted at build time (`src/app/root-document.tsx`, shared by both root layouts; CSS variable `--font-inter` → `font-sans`, the default). `latin-ext` carries the Lithuanian letters (ą, č, ę, ė, į, š, ų, ū, ž); `tests/e2e/design-tokens.spec.ts` checks they render in Inter, not a fallback.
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
| Tabs, SegmentedControl | Dashboard slices, participant switcher |
| Toast | Muted colors, auto-dismiss 4 s |
| EmptyState | Illustration-free: icon + one sentence + action |
| Skeleton | Loading states |
| Charts | Line (progress), Bar (volume), all using `--chart-*` tokens |

### Implementation (E02-T03)

Code: [`src/components/ui/`](../src/components/ui/), previewed with every variant in both themes at `/dev/ui` (dev only). Built like [shadcn/ui](https://ui.shadcn.com/) (Radix primitives from the `radix-ui` package, Tailwind classes, `cn()` from `src/lib/utils/cn.ts`), but written by hand and restyled with the tokens; `components.json` makes later `npx shadcn add` output land in the same place. Components take their text through props or children; built-in default labels ("Close", "Loading", "Remove …") are translated in the `ui` message namespace (E03-T03; counts as ICU plurals), so the components need a `NextIntlClientProvider` above them (both root layouts have one; tests use `renderWithIntl()`).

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
| Toast | `toast.tsx` · `Toaster` (root layout), `showToast(message, { description, action, id })` (`id` replaces the toast with that id instead of stacking, E04-T04), `TOAST_DURATION_MS` | [sonner](https://sonner.emilkowal.ski/), unstyled + token classes: inverted (foreground fill, background text) like the mock-ups, radius 14, bottom center (96 px up on mobile, clear of the bottom nav), **4 s**, polite live region, Alt+T focuses it. |
| Avatar, AvatarStack | `avatar.tsx` · `Avatar`, `getInitials`, `getAvatarFillClassName`; `avatar-stack.tsx` · `AvatarStack` | Photo or up to two initials on one of the new `--avatar-1..5` fills (the 300 pastels, Bark 900 text, same in both themes; picked from the name). Sizes 26 / 40 / 44 / 72 px (`xl`, E05-T05: the inviter on an invite page). `isDecorative` when the name is written next to it. AvatarStack: labelled list, overlap with a ring in `--avatar-ring` (set it to the surface color on cards), "+N" with screen-reader text. |
| Chip, Badge | `chip.tsx` · `Chip`; `badge.tsx` · `Badge` | Chip: 40 px `bg-primary-soft` pill, optional `icon`, `onRemove` adds a × (32 px visual, 44 px hit area via a transparent `::after`; Enter / Space / Delete / Backspace). Badge: 20 px status label in neutral / primary / success / warning / destructive (the PR badge is `warning`). |
| ToggleChip | `toggle-chip.tsx` · `ToggleChip` (E07-T02) | A chip switched on and off (`aria-pressed` toggle button; Space / Enter), from the New session mock-up's buddy chips: 44 px pill, optional leading `icon` (a 26 px `Avatar size="sm"`), the label truncated. Off: `border-input` outline (3:1), transparent, `hover:bg-secondary`; on: `border-primary` + `bg-primary-soft` and a 16 px `Check` in `text-primary`, so the state isn't color alone. |
| Skeleton | `skeleton.tsx` · `Skeleton` | `bg-muted` pulsing block, `aria-hidden`; mark the region `aria-busy` and say "Loading" once. |
| EmptyState | `empty-state.tsx` · `EmptyState` | `icon` + one-sentence `message` + optional `action`, centered, no illustration. |

### Combobox (E02-T04)

Searchable picker for exercises, machines, tags and buddies (`src/components/ui/combobox/`), built from Popover / Sheet + [cmdk](https://cmdk.paco.me/) 1.1.1 with cmdk's filtering off (`shouldFilter={false}`): results come from `onSearch`.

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
- Default strings are in the `ui` message namespace (`comboboxCreate`, `comboboxResultCount` — an ICU plural: "1 rezultatas", "2 rezultatai", "10 rezultatų" —, `comboboxNoResults`, `comboboxSearchFailed`, `comboboxSearch`); each has a prop.

### NumberStepper (E02-T05)

Weight and reps field with big − / + buttons (`src/components/ui/number-stepper/`), as in the Live session mock-up: 56 px, radius 14, `bg-surface` without a border, 48 × 56 px buttons, value 20 px semibold `tabular-nums`, "—" while empty.

```tsx
<FormField label="Weight">
  <NumberStepper
    {...NUMBER_STEPPER_PRESETS.weight}  // step 2.5, min 0, max 999.75, 2 decimals, unit "kg"
    label="Weight"                      // names the spinbutton and the −/+ group
    value={weight}                      // number | null (null shows "—")
    onChange={setWeight}                // gets the parsed number, never the text
    locale="lt"                         // optional; defaults to next-intl's active locale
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
- **Touch targets.** At least 44 × 44 px at every size, desktop included (no smaller "desktop" variants); small visuals get a padded hit area. `tests/e2e/ui-components.spec.ts` measures every control on `/dev/ui` at 390 px.
- **Elevation.** Cards, inputs and chips use fills; popovers, menus, dialogs and sheets add a border and the single shadow level `shadow-overlay` (`--overlay-shadow`, darker in the dark theme). Tailwind's other shadow sizes are removed.
- **Motion.** Overlays fade / pop (`animate-pop-in`, scale 0.96 → 1) or slide (`animate-sheet-in-bottom` / `-right`) in 200 ms and out in 150 ms, ease-out; colors transition in 150 ms. With `prefers-reduced-motion` one rule in the base layer of `globals.css` sets every animation and transition to 0 s (the spinner and skeleton pulse stop too).
- **Icons.** lucide at 20 px, `strokeWidth={1.5}`, `aria-hidden` when decorative; the chip × is 16 px to fit the 32 px button.

## Layout

- Mobile: bottom navigation with 4 items — **Home**, **Sessions**, **Progress**, **Buddies**; settings via avatar menu. No count badges on nav items; pending invitations and requests are surfaced on Home and in tab labels.
- Desktop (≥ 1024 px): left sidebar with the same items; content max width 1180 px.
- Header: page title, language switch and theme toggle in avatar menu.
- Scroll bars are hidden in the app shell (`scrollbar-width: none`); content still scrolls by touch, wheel and keyboard.

### App shell (E02-T06)

`src/app/[locale]/(app)/layout.tsx` validates the locale and renders `AppShell` (`src/components/common/app-shell/`). Which navigation shows is pure CSS (`lg:hidden` / `hidden lg:flex`), so server and client render the same markup.

- **Bottom navigation** (`BottomNav`, < 1024 px): fixed, `bg-background`, top border, 4 equal columns; 76 px (`--bottom-nav-height`) plus `env(safe-area-inset-bottom)` (`--bottom-nav-inset`), padding 6 / 8 / 14 px + the inset. Item: 24 px lucide icon (stroke 1.5) over a `text-xs` label; active `text-primary font-semibold` with `aria-current="page"`, others `text-muted-foreground font-medium`.
- **Sidebar** (`SidebarNav`, ≥ 1024 px): 216 px, sticky, right border, app name on top, text-only items `min-h-11 rounded-sm px-3 text-sm`, active `bg-primary-soft font-semibold` with `aria-current="page"`.
- A section stays active on its detail pages (`/lt/sessions/123` → Sessions; `isNavItemActive` in `nav-items.ts`). Settings is not a section: nothing is active there. Items and routes: `NAV_ITEMS` (Home = `dashboard`).
- **Page area**: `max-w-content` (1180 px, `--container-content`), left-aligned next to the sidebar as in the mock-up; padding 28 px top / 16 px sides on phones (plus the notch / landscape safe-area insets) and room for the bottom navigation below; 24 px sides at `lg`, 36 × 48 px from `xl`. A "Skip to content" link is the first focusable element.
- **Viewport**: the root layout exports `viewport` with `viewport-fit=cover`, which makes `env(safe-area-inset-*)` work (bottom navigation, page padding, full-height Sheet).
- **Scroll bars**: hidden for `<html>` while a shell is on the page (`html:has([data-app-shell])`) and inside the shell (`globals.css`).
- **Toasts** sit 20 px above the bottom navigation (96 px + the inset) below 1024 px, 24 px up on desktop (`--toast-offset-bottom`; sonner's own mobile breakpoint is 600 px, so the offset is set in CSS).

### Page patterns (E02-T06)

`src/components/common/page/`:

- `PageHeader({ title, subtitle?, backHref?, action? })` — the `<h1>` (24 / 30 px; 18 / 24 px on detail pages) with an optional muted `subtitle` line under it (14 / 16 px; E07-T05: a session's status), a back link (44 px ghost icon button, "Back") when `backHref` is given, an optional page `action` (E05-T02: the Buddies page's round **+**) and the avatar menu on the right. The back button is a link to the parent page, not `history.back()`, so it works when the page was opened directly.
- `AccountMenu` (in `app-shell/`) — the avatar menu: **Language** (Lietuvių / English, `menuitemradio`, opens the same path and query in the other locale and saves the `NEXT_LOCALE` cookie, see [Language](#language-lietuvių--english-e03-t02)), **Theme** (Light / Dark / System, `menuitemradio`, applies at once and keeps the menu open), both saved to the profile with a "Saved" toast once the user is loaded (E04-T04), **Settings** (link), **Sign out** (E04-T01, lucide `LogOut`, the last item; ends the Clerk session and opens the landing page; disabled until Clerk has loaded the user). Since E04-T01 the button shows the signed-in user's `Avatar size="lg"` (44 px, the Google photo or the initials on a pastel fill, as on the mock-up's Home header; the user icon until Clerk has loaded) and keeps its accessible name ("Account, language and theme"); the menu opens with the user's name (semibold) and email (muted) as a label. It is a Radix menu: Enter / Space / ↓ open it, arrows / Home / End move, Esc closes and returns focus. The theme is offered as menu radio items rather than the `ThemeToggle` radio group because a Radix menu keeps Tab inside and moves only between menu items, so a form control inside a `role="menu"` would be unreachable by keyboard (and invalid ARIA). The user comes from `useAccount()` (`components/common/auth/`), not from Clerk's hooks.
- `PageSkeleton` — `loading.tsx` of every section: header row, a card and three rows; `aria-busy` with one "Loading" status for screen readers.
- `SectionError({ error, retry, titleKey })` — `error.tsx` of every section: keeps the page header (so navigation, language and theme still work), a `role="alert"` block with a translated title, description and **Try again** (`retry()`), and reports the error to Sentry. The error message is never shown.
- Placeholder pages use `EmptyState` with a section icon and one sentence.
- Titles: each page's `generateMetadata` uses `getSectionMetadata(params, "<nav key>")` → "Treniruotės · Gym Tracker" (template in the `(app)` layout).

### Sign-in (E04-T01)

Not in the mock-ups (the canvas has no sign-in, landing or settings screens), so it follows the landing page: one centered column on `bg-background` with Clerk's `<SignIn />` card and, below it, the `LanguageSwitcher` above the `ThemeToggle`; safe-area padding top and bottom. Clerk is themed through `appearance.variables` set to the CSS custom properties (`src/lib/auth/clerk-appearance.ts`): `colorPrimary` → `var(--primary)`, `colorBackground` → `var(--card)` (a fill, like other cards), `colorForeground` / `colorMutedForeground` / `colorBorder` / `colorInput` / `colorRing` / `colorDanger` → their tokens, `colorShadow: transparent` (cards have no shadow), `borderRadius` 12 px (`--radius-md`), font inherited (Inter). Because the values are `var(--…)`, Clerk's `color-mix()` shades switch with the `.dark` class without re-rendering. Clerk's own layout, spacing and "Secured by Clerk" footer are kept. Texts: `CLERK_LOCALIZATIONS` (`lt-LT` translated by us, `en-US` Clerk's own).

### Landing page (E04-T05)

`/[locale]` for signed-out visitors (signed-in users are redirected to Home). Not in the mock-ups (the canvas has no landing screen), so it is built from the existing patterns and the earth-tone tokens, with one primary action:

- One centered column on `bg-background`, at most 448 px wide on phones and tablets (896 px from 1024 px), 16 px gutters, safe-area padding top and bottom.
- **Header:** a 56 px `bg-primary-soft` circle with lucide `Dumbbell` (28 px, `text-primary`) as the app mark, the app name as the `h1` (30 px, semibold), the value proposition (18 px, `text-muted-foreground`), then **Continue with Google**: the primary `Button` `size="lg"` (56 px, radius 14, the mock-ups' main button), full width below 640 px (thumb reach), at least 288 px wide above. It sits right under the value proposition so it is in view without scrolling at 360 × 740. While Clerk opens Google it shows the button's spinner ("Opening Google sign-in" for screen readers); if that fails, a `role="alert"` line in `text-destructive` below it says so and the button works again. Without Clerk keys it is the same button as a link to the sign-in page. No Google logo: the button is the app's primary color like every main action, and Google's logo may only be used in its own colors, so the text says it.
- **Benefits:** three `Card`s (radius 20, `bg-card`, no shadow), each a 40 px `bg-primary-soft` circle with a lucide icon (`Users`, `History`, `ChartLine`; 20 px, 1.5 stroke, `text-primary`), an `h3` (16 px, semibold) and one muted 14 px sentence. One column on phones, three columns from 1024 px. The section has a visually hidden `h2` ("Why Gym Tracker").
- **Switches:** the `LanguageSwitcher` above the `ThemeToggle`, centered at the bottom (`mt-auto`), under a visually hidden `h2` ("Language and theme"). They change only this device; after the first sign-in a new profile takes these values (E04-T04).
- **Open Graph image** (`/{locale}/og-image.png`, 1200 × 630): the light theme's `--background`, the mark in `--primary` on `--primary-soft`, the app name in `--foreground`, the tagline ("Train together, track together.") in `--muted-foreground` and the three benefit titles as `--surface` pills. The colors are read from `globals.css` at build time (`readTokenColors()`, `src/lib/seo/`), so they follow the tokens without a `raw-color-allowed` exemption. Font: `ImageResponse`'s built-in Geist (it has the Lithuanian letters), not Inter.
- Checked at 360 px in both languages and themes (no horizontal scroll; the three Lithuanian theme options wrap onto two rows), and with Lighthouse (mobile).

### Settings page (E04-T04)

`/[locale]/settings`, opened from the avatar menu. Not in the mock-ups (no settings screen on the canvas), so it is built from the existing patterns:

- `PageHeader` with the back link to Home (settings isn't a navigation section, so nothing in the nav is active), then one column of `Card`s, `gap-5`, at most 672 px wide on desktop. Each card has an `h2` title (`CardTitle as="h2"`) and a muted one-line description.
- **Account:** `Avatar size="lg"` (photo or initials; decorative because the name is written next to it), then a definition list — "Name" / "Email" as muted 14 px labels, the name semibold, the email breaking anywhere (long addresses at 360 px). Plain text, no inputs: the description says "Managed by Google: …". **Manage account** (secondary button, lucide `UserCog`) opens Clerk's account dialog (`openUserProfile()`, themed by `CLERK_APPEARANCE`).
- **Preferences:** the `LanguageSwitcher` above the `ThemeToggle` (the same order as on the landing page), with the description "Saved to your account, so they follow you to every device you sign in on." Every change applies at once and a toast says **Saved** / **Išsaugota** (one toast, replaced on every change; after a language switch it appears on the new page in the new language). If saving fails: "Couldn't sync to your account. The change applies on this device only."
- **Your data:** "Coming soon: …" and the **Export data** (secondary, `Download`) and **Delete account** (destructive, `Trash2`) buttons, disabled until E10-T05.
- **Sign out:** a large secondary button with `LogOut` at the end, full width below 640 px.
- Checked at 360 px in both languages and themes (no horizontal scroll; the three Lithuanian theme options wrap onto two rows inside the control's rounded frame).

### Buddies / Add-buddy sheet (E05-T02)

`/[locale]/buddies`. The canvas has the Buddies page (`Buddies.dc.html`: round 44 px primary **+** top right, incoming request card, buddy rows) but no Add-buddy sheet, so the sheet follows the Combobox's phone sheet and the Buddies rows:

- **+ button**: `Button size="icon"` (primary, lucide `Plus`, 44 px round), named "Add buddy" / "Pridėti draugą", passed to `PageHeader` as `action` (left of the avatar menu). The page body is described under E05-T03 below.
- **Sheet** (`AddBuddyButton` in `src/features/buddies/components/`): `Sheet size="full"` on phones (fills the visual viewport, so the field and results stay above the keyboard; the field gets focus on open), the 448 px right-hand panel from 1024 px. Title "Add buddy" in a 44 px header row. Content mounts only while open: each opening starts empty.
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
- **Home pending row** (`PendingBuddyRequestsLink`), from the mock-up's "2 session invitations" row: a link, min 52 px, radius 14 px (`rounded-lg`), 1 px `border-border`, padding 0 16 px, gap 12 px: an 8 px `bg-destructive` dot, "{count} buddy requests" (ICU plural, LT "2 draugystės kvietimai") and a muted 18 px chevron; opens the Buddies page. Hidden at 0. It sits at the bottom of Home, as on the mock-up; session invitations got their own row above it in E07-T03 (both rows are `PendingCountLink`, `src/components/common/page/`).
- Checked at 390 px and 360 px in light and dark, EN and LT (long names wrap in the cards and truncate in rows; no horizontal scroll).

### Buddy list (E05-T04)

From the Buddies mock-up's rows (`Buddies.dc.html`); the ⋯ menu, confirmation, filter and empty-state button aren't on the canvas, so they use the core components.

- **No tabs.** Incoming request cards (E05-T03) sit above the list on the same page, as on the mock-up.
- **Rows** (`BuddyList`): min 68 px, `gap-3.5`, 40 px decorative `Avatar`, name 16 px medium (truncated), then two muted 14 px lines: "Last trained together {relative}" (`format.relative`, e.g. "3 days ago" / "prieš 3 dienas") or "Not trained together yet" / "Dar nesitreniravote kartu", and "Buddies since {date}". `border-border` dividers. Order: most recent shared session first, never-trained after, ties by name in the active language (filled since E07-T02). Since E07-T02 the avatar and text are a link (`flex-1`, the whole height of the row, focus ring) named "Start session with {name}" / "Pradėti treniruotę su: {name}" and described by the two muted lines, ending in the mock-up's muted 18 px `ChevronRight`; it opens the New session form with that buddy selected. The ⋯ button stays outside the link (no nested controls); a long press on the link opens the menu and doesn't navigate.
- **⋯ menu**: a 44 px ghost icon button (lucide `Ellipsis`, muted), named "More actions for {name}" / "Daugiau veiksmų: {name}", opening a `DropdownMenu` (end-aligned) with **Remove buddy** (`variant="destructive"`, `Trash2`). A **long press** on the row (500 ms, cancelled by moving more than 10 px) or `contextmenu` (Android long press, right click) opens the same menu (`useLongPress()` in `src/components/ui/`); the row has `select-none` and no iOS touch callout. The ⋯ button stays the accessible way in.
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

### New session form (E07-T02)

`/[locale]/sessions/new`, from the canvas's `NewSession.dc.html` (light and dark). Entry points: the Sessions header's round **+** (44 px primary, lucide `Plus`, "New session", as on `Sessions.dc.html`), Home's **Start session** (primary `lg`, full width, at the top; replaced by the active session's card while one runs, E07-T07) and the buddy rows' links (above).

- **Header:** `PageHeader` "New session" / "Nauja treniruotė" with the back chevron to Sessions (the mock-up's × to Home is replaced by the app's back-link pattern). Content max 512 px wide.
- **Active session warning** (only while one is running): a `bg-primary-soft` block (radius 18, padding 18) "You have an active session. Continue it instead?" / "Jūsų treniruotė jau vyksta. Gal tęsti ją?" with **Continue** (secondary `sm`, named "Continue {title}") under it on phones, beside it from 640 px. A polite status; it doesn't block the form.
- **When:** muted 14 px label; a 56 px `bg-surface` row (radius 14, 16 px text) "Now · Friday 07:51" / "Dabar · 07:51, penktadienis" (`weekdayTime` format preset; just "Now" in the server HTML, the time fills in on the client and follows the clock) with a muted 18 px `ChevronDown`. Tapping it, or **Plan for later** while it is still "now", replaces it with the native `datetime-local` input (the Input style; the browser's picker, in the device's language) set to the next full hour, focused and opened where allowed, and a ghost `sm` **Back to now** under it. A past time on **Plan for later**: "Pick a time in the future." / "Pasirinkite būsimą laiką." under the field (destructive text and ring).
- **Who's coming:** muted 14 px label, then the buddies as `ToggleChip`s (26 px avatar + name, gap 8 px, wrapping) in a group named by the label, in the buddy list's order. More than 8 buddies: the buddy list's filter field above the chips (chosen buddies stay visible). No buddies: one muted line "Add gym buddies to invite them. You can also train on your own." with a **Buddies** link.
- **Add title or location:** a ghost `sm` row with a 16 px `Plus` in muted text (as on the mock-up). Opened: **Title** (placeholder: the default title for the chosen day, e.g. "Tuesday session" / "Antradienio treniruotė"; focused) and **Location** (placeholder "Gym or place"), both max 100 characters, then "Recent locations" (muted 14 px) and up to 5 secondary `sm` buttons that fill the field.
- **Actions** below the fields (gap 32 px between sections): **Start now** (primary `lg`, full width, 56 px) and **Plan for later** (ghost `md`, full width). The clicked one spins ("Creating the session") until the session page opens; the other is disabled meanwhile. Errors: a toast (a refused invitation: "Someone you chose can’t be invited anymore. Check who’s coming and try again.", else the `errors.*` text).
- **Session page** (minimal until E07-T05; see [Session page](#session-page-e07-t05)): `PageHeader` with the title (or the default) and back to Sessions; a muted facts list with 20 px icons — `CalendarClock` "Active · {date time}" / "Planned · …" and `MapPin` location; "Who's coming" (muted 14 px `h2`) with participant rows (40 px avatar, name, "Organizer" / "Going" / "Invited"); an `EmptyState` (`Dumbbell`) "Exercises and sets will appear here."
- Checked at 390 px and 360 px, light and dark, EN and LT (default, expanded with the past-time error, with the active-session warning), plus the Buddies rows, Sessions header, Home button and the session page: no horizontal scroll; long names and "Žydrūnė Šimkutė-Bernotienė" fit their chip.

### Sessions page (E07-T03)

`/[locale]/sessions`, from the canvas's `Sessions.dc.html` / `SessionsDark.dc.html` (light and dark; the empty states, month headings and loading aren't on the canvas and follow the existing patterns).

- **Header:** `PageHeader` "Sessions" with the round **+** (E07-T02). Content max 672 px wide (`max-w-2xl`) so a row's trailing label stays near its title on desktop.
- **Tabs** (`Tabs` from `src/components/ui/tabs.tsx`, named "Session lists"): **Upcoming**, **Invitations · 2** (ICU plural; just "Invitations" at 0; no badge anywhere, not on the navigation either), **History**. LT: "Artėjančios", "Kvietimai · 2", "Istorija". The open tab is in the URL (`?tab=invitations` / `?tab=history`, none for Upcoming; anything else opens Upcoming), so Home links to a tab and a reload or language switch keeps it; switching replaces the URL without a server round trip. Every panel stays mounted (inactive ones `hidden`), so History keeps its loaded pages.
- **Rows** (`SessionRow`, plain rows, not cards): the whole row is a link to the session page; min 72 px, gap 16 px, `border-border` dividers. A 48 px date column — the short weekday (12 px uppercase muted, "TUE" / "AN") over the day of the month (18 px semibold; "4" / "04" as each language writes it), the full date for screen readers — then the title (16 px medium, truncated; the default "{weekday} session" when it has none) over one muted 14 px line, and at most one trailing 14 px medium label: **Continue** / **Respond** in `text-primary`, "Cancelled" muted.
- **Muted line** (`useSessionRowDetails()`): the start (or planned) time, then who else is coming by first name — "18:05 · with Jonas and Ona", "07:30 · with Rūta · 1 invited", "10:00 · 2 invited", "· with Jonas, Ona and 1 other", "· Solo"; LT "Kartu: Jonas ir Ona", "Pakviesta: 1", "Be draugų" (no case endings needed). Invitations: "19:00 · Jonas invited you" / "Jonas kviečia".
- **Upcoming:** active sessions first with **Continue** (latest started on top), then planned ones soonest first.
- **Invitations:** pending invitations to planned / running sessions, newest first; the row opens the session page. E07-T04 replaced the **Respond** label with **Decline** / **Accept** under each row (below).
- **History:** completed and cancelled sessions, newest first, under muted 14 px month headings ("December 2026" / "2026 m. gruodis"; the rows' day numbers alone would be ambiguous). Cancelled rows: title and day muted, "Cancelled" label. 20 per page; the next page loads when a ghost **Show more** at the end comes within 200 px of the screen (it also works by tap and keyboard; spinner "Loading more sessions" while loading; gone after the last page; a failure shows the error toast and keeps the button to try again).
- **Empty states** (`EmptyState`): Upcoming — `CalendarDays`, "No upcoming sessions. Start one now or plan one for later." + **Start session** (primary, `NewSessionButton variant="compact"`); Invitations — `Mail`, "No invitations right now. Sessions your gym buddies invite you to will appear here." + **See your buddies** (secondary, Buddies page); History — `History`, "Sessions you complete will appear here." + **Start session**.
- **Home:** a "2 session invitations" / "2 kvietimai į treniruotes" pending row (as on `Main.dc.html`) above the buddy-requests row, opening `?tab=invitations`; the two rows are a group with 12 px between them.
- Checked at 390 px and 360 px, light and dark, EN and LT (each tab with data, each empty state, History after scrolling to the end, Home's rows) and at 1280 px: no horizontal scroll, no console errors.
- **Deviations from the mock-up:** the active row's date column shows the day like every other row (the mock-up has "Today" / "18:05": "ŠIANDIEN" doesn't fit 48 px, and the time is on the muted line); History rows show the time and who came instead of "5 exercises" and have no PR count (exercises and PRs come with E08 / E09); History rows open the session page, not the summary (E09-T02); month headings added.

### Session invitations and leaving (E07-T04)

Not on the canvas (the Sessions mock-up only has the **Respond** label; no invitation preview, leave or owner's statuses), so these follow the Buddies page's request cards, the New session form's notice and Remove buddy's confirmation.

- **Invitations tab:** each invitation is the E07-T03 row (still a link to the session page, without the **Respond** label: the buttons say it) with **Decline** (secondary) and **Accept** (primary) under it in two equal columns, `size="sm"` (44 px), 16 px below; the buttons sit next to the link, not in it. Named with the session: "Accept invitation to {title}" / "Priimti kvietimą: {title}". Answering is optimistic: the row disappears at once with the tab label's count ("Invitations · 1"), focus moves to the list, a toast confirms ("You joined {title}" / "Prisijungėte: {title}", "Invitation to {title} declined" / "Kvietimas atmestas: {title}"); an accepted session shows up in Upcoming with the refreshed page. A failure brings the row back with "This invitation has changed. The page is up to date now." (answered elsewhere, removed, the session finished) or the `errors.*` text.
- **Session page, invited user:** a read-only preview (no Leave, no future E07-T05 actions) with a banner at the top: `bg-primary-soft`, radius 18 px, padding 18 px (the New session form's notice), a region named "Invitation": "**Jonas Petraitis** invited you. Join?" / "**Jonas Petraitis** kviečia jus į treniruotę. Prisijungsite?" (name medium; "You’re invited. Join?" when the inviter's account is gone), then **Decline** / **Accept** as on the tab. The clicked button spins ("Joining the session" / "Declining the invitation") and the other is disabled until the page has refreshed: after Accept it is the member's page, after Decline the user lands on the Invitations tab with the toast. Shown only while the session is planned or active.
- **Leave session** (accepted participants, not the owner, planned or active sessions): a secondary `md` button with lucide `LogOut` at the bottom of the page (since E07-T05 a destructive item of the ⋯ menu), opening a centered `alertdialog` "Leave session?" / "Palikti treniruotę?" — "You won’t see {title} anymore and can’t log sets in it. Sets you’ve already logged stay in your history." — **Cancel** (secondary) / **Leave** (destructive), stacked full width on phones with Leave on top. The button spins ("Leaving the session") until the user lands on the Sessions page with "You left {title}" / "Palikote treniruotę: {title}".
- **Who's coming, owner's view:** every invitee with their answer: "Going", "Invited", "Declined", "Left", "Removed" (LT "Dalyvauja", "Pakviesta", "Atsisakė", "Išėjo", "Pašalinta"), in that order after the organizer; the names of people who aren't coming are muted. Other participants see only who is going or invited.
- **No access any more:** someone who declined, left or was removed and opens the session's link is sent to the Sessions page (the Invitations tab after declining), not a 404.
- Checked at 390 px and 360 px, light and dark, EN and LT (the tab with two invitations, the banner, the member's page with Leave, the dialog, the owner's statuses, and the accept / decline / leave flows with their toasts): no horizontal scroll, no console errors; "Rūta Žydrūnė Kazlauskaitė" fits, the LT banner wraps to two lines.

### Session page (E07-T05)

`/[locale]/sessions/[id]`, from the canvas's `Session.dc.html` / `DesktopSession.dc.html` (light and dark) for the header; the menu, sheets, confirmations, cancelled banner and summary aren't on the canvas and follow the Buddies page's ⋯ menu, the Add-buddy sheet, Remove buddy's confirmation and the New session form.

- **Header** (`SessionHeader` on `PageHeader`): back chevron, the title (`text-lg`, 24 px on desktop) and under it the status line (14 px, 16 px on desktop): "Active · 42 min" / "Vyksta · 42 min" in `text-primary font-medium` (ticks each minute; "1 h 5 min" / "1 val. 5 min"), else muted "Planned · {date time}", "Completed · {date time}", "Cancelled · {date time}". Desktop adds " · with Jonas and Ona" (the Sessions rows' wording). Right: on desktop the main action — **Start session** (primary `md`, lucide `Play`) or **Complete session** (secondary `sm`, as on the mock-up) — then the ⋯ (44 px ghost icon, "Session actions" / "Treniruotės veiksmai") and the avatar menu (kept, unlike the mock-up, as on every app page).
- **⋯ menu** (20 px icons): **Session details** (`Info`), the owner's **Edit details** (`Pencil`) and **Invite buddies** (`UserPlus`), **Complete session** (`CircleCheck`, phones only), **Reopen session** (`RotateCcw`, completed < 7 days ago), then destructive **Leave session** (`LogOut`, members other than the owner) / **Cancel session** (`Ban`, owner). Invited users and cancelled sessions: only Session details. Reopen runs at once (the ⋯ spins, "Reopening the session").
- **Phones:** a planned session's **Start session** is a full-width primary `lg` button under the header; Complete is in the menu (the mobile mock-up has none on screen).
- **Session details** sheet (bottom sheet on phones, right panel on desktop; focus on the sheet): the muted facts list (`CalendarClock` start / planned time, `MapPin` location) and "Who's coming" with the E07-T04 rows; on the owner's planned / active session each invited or going person (not the organizer) has a ⋯ "Actions for {name}" → destructive **Remove from session** (`UserMinus`) → `alertdialog` "Remove from session?" — "{name} won’t see {title} anymore and can’t log sets in it. Sets they’ve already logged stay in their history." — **Cancel** / **Remove**; the row then says "Removed", toast "{name} removed from the session" / "Pašalinta iš treniruotės: {name}".
- **Edit details** sheet: **When** (planned only; the native `datetime-local`, own error "Pick a time in the future." instead of the browser's), the New session form's Title (default title as placeholder) and Location with recent locations, opened; **Save** (primary, full width, "Saving the details"); toast "Session details saved".
- **Invite buddies** sheet: the New session form's buddy chips for buddies not going or invited (decliners, leavers and removed people can be invited again), then **Invite 2** (primary, full width; disabled at 0, "Invite"); toast "2 invitations sent" / "Išsiųsti 2 kvietimai"; "All your buddies are already on this session." when none is left; no buddies: the form's line with the Buddies link.
- **Confirmations** (`SessionConfirmDialog`, centered `alertdialog` like Remove buddy, stacked on phones with the action on top; the action spins and the dialog stays until done): "Complete session?" with a medium summary line "43 min · 3 people" / "43 min · 3 dalyviai" and "Everyone on {title} will see it as completed. You can reopen it within 7 days." — **Keep going** / **Complete** (primary); "Cancel session?" — "{title} will be cancelled for everyone. It stays in History and can’t be changed." — **Keep session** / **Cancel session** (destructive); Leave as in E07-T04. Focus returns to the ⋯ or the Complete button.
- **Cancelled:** a `bg-surface` block (radius 18, padding 18) with a muted `Ban` icon: "This session was cancelled. It can’t be changed." / "Ši treniruotė atšaukta. Jos keisti negalima."
- **Completed summary** (until E09-T02's summary screen): a `bg-surface` block, two columns: "Duration" / "1 h 5 min", "People" / "3 people" (14 px muted labels, 20 px semibold tabular values). Exercises and sets come with E08.
- **Toasts:** "{title} started / completed / reopened / cancelled"; failures "This session has changed. The page is up to date now." or "This session is locked for editing." (`errors.locked` since E07-T06).
- Checked at 390 px and 360 px, light and dark, EN and LT (active, planned, completed, cancelled, the owner's and a member's menu, an invitee's view, the details, edit and invite sheets, the complete and cancel confirmations) and at 1280 px (light / dark; active with the Complete button and "with Jonas and Ona", planned in LT, the details panel): no horizontal scroll, no console errors; "Ona Žydrūnė Šimkutė-Bernotienė" truncates in the details rows. The whole flow (edit, re-invite, start, a member completes, reopen, remove, cancel) was run in the browser.
- **Deviations from the mock-up:** the avatar menu stays in the header; participants and location are in the details sheet on desktop too (plus the "with …" line); the mock-up's bottom **Add exercise** bar and the exercise list are E08 (the placeholder stays).

### Edit lock (E07-T06)

Not on the canvas; follows the session page's status line and summary card.

- **Status line:** a completed session past its 7-day edit window (`isEditable` false) says "Locked · completed {date time}" / "Užrakinta · baigta {date time}" instead of "Completed · {date time}" (same muted 14 px text; wraps to two lines at 360–390 px).
- **Summary card:** under Duration / People, a muted 14 px line spanning both columns with a 20 px `Lock` icon (decorative): "Sessions can be changed for 7 days after they’re completed." / "Treniruotę galima keisti 7 dienas po jos pabaigos." — why there is nothing to edit. No banner: being locked is the normal end state of a session, unlike cancelling.
- **Controls:** the ⋯ menu has only **Session details** (no Edit details, Reopen; the details sheet has no remove buttons), for the owner and members alike; E08's logging controls follow the same `isEditable`.
- **Failures:** a write that comes after the window closed (page left open) toasts `errors.locked`, "This session is locked for editing." / "Šios treniruotės redaguoti nebegalima."; the edit sheet closes, the refreshed page shows the locked state.
- **Sessions › History** rows get no "Locked" label: nearly every row older than a week would carry it.
- Checked at 390 px and 360 px, light and dark, EN and LT (the owner's and a member's locked session; a 6-day-old one still offering Edit details and Reopen at 390 px): no horizontal scroll, no console errors.

### Home (E07-T07)

`/[locale]/dashboard`, from the canvas's `Main.dc.html` / `MainDark.dc.html` (phones) and `DesktopHome.dc.html` (desktop, without E09-T05's parts). The new-user steps and the state with nothing to show aren't on the canvas and follow the Sessions rows and the pending row.

- **Order:** `PageHeader` "Home" / "Pradžia", then one column (at most 672 px wide on desktop, like the Sessions page), 28 px apart: the active session's card **or** **Start session** (primary `lg`, full width), **Up next**, **Get started** (new users), and the pending rows at the bottom. A section shows only when it has something; with nothing at all, Home is the header and **Start session**.
- **Active session card** (`ActiveSessionCard`, `Card variant="soft"`, a region named by the session's title): padding 24 / 20 / 20 px (24 × 28 px on desktop); an 8 px `bg-primary` dot and the status line "Active · 42 min" / "Vyksta · 42 min" (`SessionStatusLine`, `text-primary` medium 14 px, ticking), the title (20 px semibold, the default "Friday session" when it has none) and who else is there (16 px muted: "with Jonas and Ona", "Solo"), then **Continue** / **Tęsti** (primary `lg`, full width on phones; to the right of the text at its own width on desktop, as on `DesktopHome`), described by the title. It is the only filled, tinted block and the only primary button on the screen, so it is the most visible element. With several active sessions, the latest started (the first of Upcoming); the others are in Sessions › Upcoming.
- **Up next** (`UpNextSession`): a muted 14 px `h2` "Up next" / "Artimiausia" over one Sessions-list row (`SessionRow`: 48 px date column, title, "07:30 · with Rūta"), the soonest planned session, opening its page. Hidden when nothing is planned.
- **Get started** (`OnboardingStepList`, new users: no completed session yet): a muted 14 px `h2` "Get started" / "Pradėkite" over an ordered list of three link rows (min 72 px, dividers like the Sessions rows, a 20 px muted chevron): a 32 px marker — the next step's number on `bg-primary` (`aria-current="step"`), a done step's 20 px `Check` on `bg-primary-soft` with a muted title ("Done" / "Atlikta" for screen readers), a later step's number in a 1 px `border-input` circle — then the title (16 px medium) over a 14 px muted line: "Add a gym buddy" (Buddies), "Start your first session" (New session form), "Log your first set" (the active session, else the New session form). LT: "Pridėkite treniruočių draugą", "Pradėkite pirmą treniruotę", "Užregistruokite pirmą seriją".
- **Pending rows:** E05-T03's / E07-T03's `PendingCountLink`s, "2 session invitations" (→ Sessions › Invitations) above "1 buddy request" (→ Buddies), 12 px apart, each hidden at 0. Two rows rather than the scope's one combined row: each count matches the page it opens, and a combined row would have no single right place to open; in the usual case only one kind is pending and Home shows one row, as on the mock-up.
- Checked at 390 px and 360 px, light and dark, EN and LT, and at 1280 px (light / dark), for an active session with Up next and both pending rows, planned only, a brand-new user (with a buddy request), a new user with a buddy and a running solo session, and nothing at all: no horizontal scroll, no console errors.
- **Deviations from the mock-up:** the header stays the app's `PageHeader` "Home" with the avatar menu instead of "Hi, Lukas" and the date (a greeting with a name needs the vocative in Lithuanian — "Labas, Lukai" — which the profile's name doesn't give; not in the task's scope); Up next uses the Sessions rows' plain date column instead of the 52 px `bg-surface` tile, so a session looks the same on Home and in Sessions; the pending rows follow the content instead of being pinned to the bottom of the screen (`margin-top: auto`), as the page scrolls on small phones; desktop has no month stats, heatmap or week agenda yet (E09-T05; desktop's Up next is the same single row until then).

## Iconography

`lucide-react`, 1.5 px stroke, 20 px default size, colored with `currentColor`.

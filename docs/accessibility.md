# Accessibility

Target: **WCAG 2.1 AA** in both themes. Audited in E10-T02 (December 2026) with axe 4.14, keyboard only, zoom, reduced motion and a contrast check. **VoiceOver on an iPhone is still to do**: [script below](#voiceover-on-iphone-to-do).

## What is checked, and where

| Check | How | Runs in CI |
|---|---|---|
| axe (WCAG 2.2 A and AA rules, best practices; any impact fails) on every page in `support/key-pages.ts`, empty pages, and open dialogs, sheets, menus, pickers, form errors and toasts, light and dark, phone and desktop | `tests/e2e/accessibility.e2e.ts` | yes |
| Logging, editing and deleting a set with the keyboard alone; menus keep and return focus; focus never hidden behind the bars | `tests/e2e/accessibility-use.e2e.ts` | yes |
| 200% and 400% zoom of a 1280 px window (640 and 320 px wide, in Lithuanian): nothing wider than the window, a set can be logged | same | yes |
| `prefers-reduced-motion`: no animation or transition takes time | same | yes |
| Contrast of token pairs, including charts, heatmap and hover colors | `npm run check:contrast` | yes |
| Screen reader | by hand, script below | no |

**axe exceptions** (`tests/e2e/support/accessibility.ts`): no rule is off. While a menu is open only the menu is scanned: Radix hides the page behind it from screen readers and keeps Tab inside, but axe knows only dialogs as modal and reports the hidden page (`aria-hidden-focus`, `region`, …). The keyboard test proves Tab stays in the menu. A toast is scanned only in its own state, held by the pointer, because one fading in or out fails the contrast check for a moment.

## Findings

Severity: **serious** blocks or misleads someone, **moderate** slows them down, **low** is a nuisance.

| # | Finding | Severity | Status |
|---|---|---|---|
| 1 | White label on a hovered primary button was 4.07:1 (hover faded the fill) | serious | fixed: `--primary-hover`, `--destructive-hover` |
| 2 | The avatar's initials were text missing from the avatar button's name (WCAG 2.5.3) | serious | fixed: drawn by CSS |
| 3 | A buddy's row was named "Start session with …" and not by the text it shows (WCAG 2.5.3) | serious | fixed: named by its content, then "Start session" |
| 4 | On desktop the exercise, tag and machine pickers opened as dialogs without a name | serious | fixed: named by their label |
| 5 | Focus was lost when the focused control went away: deleting or discarding a set, Retry, closing a note, removing a tag, machine or filter chip | serious | fixed: goes to the next item, else the nearest control |
| 6 | Following a link announced nothing, and left focus nowhere when the link was gone | serious | fixed: `PageAnnouncer` reads the new title and focuses the content |
| 7 | A focused control could sit behind the bottom navigation or the Add exercise bar (WCAG 2.4.11), and a heatmap day behind the weekday names | moderate | fixed: scroll padding |
| 8 | "Enter the weight" was shown but not announced | moderate | fixed: focus moves to the weight field |
| 9 | Names read "Lat pulldown , Lat pulldown machine" | low | fixed: `SpokenComma` |
| 10 | Logging with VoiceOver on a real iPhone is unverified | – | **open**, owner: maintainer |
| 11 | With text at 200% *on a phone* (about 196 px of room, beyond WCAG 1.4.10's 320 px), Sessions, New session, Progress, an exercise's page and Settings scroll sideways by 65–178 px: button and tab labels don't wrap | low | **open**, owner: maintainer |
| 12 | The training calendar is one Tab stop for the keyboard, but a swiping screen reader passes every training day; the session list has the same content | low | **open**, owner: maintainer |

**Looked at, nothing to fix.** Personal records in the progress chart differ from other points by shape and size (larger diamonds, round dots), not only by color, with a legend; the chart is one image with a summary, and the list under it has every value. The heatmap is a toolbar whose days are named links or buttons. Tag filters are toggle buttons with a check mark. Zoom isn't blocked by the viewport tag. Long names cut with "…" are whole in the accessible name.

## Rules that keep it so

- A control's name contains its visible text. Between the parts of a row's name use `SpokenComma`, not an `sr-only` comma.
- Before removing the control that has focus, move the focus: `focusNeighborItem()` for lists.
- A bar fixed to the bottom needs `data-bottom-bar` or a new `scroll-padding-bottom` rule in `app.css`.
- A filled control's hover is a token of its own, with a pair in `scripts/contrast/contrast-pairs.mts`; opacity lowers the label's contrast.
- What loads on demand keeps a real, focusable button meanwhile, `aria-busy` while it loads, and says in a toast when it couldn't. Opened with a key, its first item gets focus as if it had been there (`DropdownMenu`, `useModuleOnceOpened`).
- A new page goes in `support/key-pages.ts`; a new dialog or menu gets an `expectAccessible()` in `accessibility.e2e.ts`.

## VoiceOver on iPhone (to do)

About 10 minutes, in Safari. Settings → Accessibility → VoiceOver → on. Swipe right = next, double tap = activate. Note anything unnamed, read twice, skipped, or where the cursor jumps to the top of the page.

1. **Home → Sessions → +.** Each page's title is read as it opens. **Start now**: the session's title is read.
2. **Add exercise**, double tap, type "lat pulldown". The number of results is read; swipe to the option: "Lat pulldown, Lat pulldown machine". Double tap it.
3. Swipe to **Add set 1** and double tap without a weight: the cursor goes to **Weight, kg** and "Enter the weight (0 for bodyweight)." is read.
4. Type 60 (or double tap **Increase by 2.5 kg**; the new value is read). **Reps**: 10. **Add set 1**: "Set 1 added: 60 kg × 10".
5. **Edit set 1: 60 kg × 10**, change the weight, **Save**: the cursor is back on the set.
6. **Delete set 1**: the cursor is on **Add set 1**.
7. **Actions for Lat pulldown → Add note**, type, **Done**: "Saved", and the cursor is on the note.
8. Add a set again, then **Session actions → Complete session → Complete**: the summary's title is read.
9. **Progress → Lat pulldown**: the chart is read as one image with its summary.

If all of it works, tick the VoiceOver criterion in [E10-T02](epics/E10-quality-launch.md) and finding 10.

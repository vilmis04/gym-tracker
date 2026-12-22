import { type themePreferenceSchema } from "./theme-preferences";

import type * as z from "zod/mini";

export type ThemePreference = z.infer<typeof themePreferenceSchema>;

/**
 * Called after the user picks a theme; signed-in pages pass
 * `saveThemeToProfile` (E04-T04), which saves it to `profiles.theme`.
 */
export type OnThemePreferenceChange = (preference: ThemePreference) => void;

export interface UseThemePreferenceOptions {
  onThemePreferenceChange?: OnThemePreferenceChange;
}

export interface ThemePreferenceState {
  /** `undefined` until hydrated: the server can't read local storage. */
  themePreference: ThemePreference | undefined;
  setThemePreference: (preference: ThemePreference) => void;
}

import { usePage } from "@inertiajs/react";
import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";

import { useLocaleSwitch } from "@/components/common/language/use-locale-switch";
import { themePreferenceSchema } from "@/components/common/theme/theme-preferences";
import { savePreferences } from "@/lib/profiles/save-preferences";

/**
 * Brings the account's language and theme to this device right after
 * signing in (E04-T04): a user who switched to English on their phone gets
 * English on the desktop as soon as they sign in there. The server says so
 * once, in the `signedIn` flash of the first page after signing in; the
 * language switch opens the same page in the saved locale, the theme goes
 * to next-themes' local storage.
 *
 * Afterwards this device's own switches win (and are saved to the account
 * by the avatar menu and the settings page). A user who never saved
 * preferences (a new user) has no saved theme: then this device's current
 * theme is saved instead (the server already saved the language the user
 * picked on the landing page).
 *
 * Renders nothing. Mounted in the signed-in layout.
 */
export function ApplySavedPreferences() {
  const signedIn = usePage().flash.signedIn;
  const { switchLocale } = useLocaleSwitch();
  const { theme, setTheme } = useTheme();
  const appliedFlashRef = useRef<object | null>(null);

  useEffect(() => {
    if (signedIn === undefined || appliedFlashRef.current === signedIn) return;
    appliedFlashRef.current = signedIn;

    const { savedLocale, savedTheme } = signedIn;
    if (savedTheme === null) {
      // An unknown stored value (local storage is user-editable) isn't saved.
      const deviceTheme = themePreferenceSchema.safeParse(theme).data;
      if (deviceTheme !== undefined)
        void savePreferences({ theme: deviceTheme });
      return;
    }
    if (savedTheme !== theme) setTheme(savedTheme);
    if (savedLocale !== null) switchLocale(savedLocale);
  }, [signedIn, switchLocale, theme, setTheme]);

  return null;
}

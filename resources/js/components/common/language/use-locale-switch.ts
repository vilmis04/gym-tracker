import { router, usePage } from "@inertiajs/react";
import { useCallback } from "react";
import { useLocale } from "use-intl";

import type { Locale } from "@/lib/i18n/i18n.types";
import { getLocalizedUrl } from "@/lib/i18n/localized-url";

import type {
  LocaleSwitchState,
  UseLocaleSwitchOptions,
} from "./language.types";

/**
 * The active locale and a switch that opens the same page, query included,
 * in another locale ("/lt/sessions?tab=x" → "/en/sessions?tab=x"; the
 * server then remembers it in the locale cookie) and then calls
 * `onLocaleChange` (the hook for saving it to the user's account).
 */
export function useLocaleSwitch({
  onLocaleChange,
}: UseLocaleSwitchOptions = {}): LocaleSwitchState {
  const locale = useLocale();
  const { url } = usePage();

  const switchLocale = useCallback(
    (targetLocale: Locale) => {
      if (targetLocale === locale) return;
      router.visit(getLocalizedUrl(url, targetLocale), {
        replace: true,
        preserveScroll: true,
      });
      onLocaleChange?.(targetLocale);
    },
    [locale, url, onLocaleChange],
  );

  return { locale, switchLocale };
}

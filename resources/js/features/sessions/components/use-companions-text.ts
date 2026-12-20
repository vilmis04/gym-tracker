import { useMemo } from "react";
import { useLocale, useTranslations } from "use-intl";

/**
 * Who someone trains with, in the active language: "with Jonas and Ona" /
 * "kartu: Jonas ir Ona"; more than 3 names are shortened to "with Jonas,
 * Ona, and 2 more". `null` without companions (the caller says "solo" or
 * nothing).
 */
export function useCompanionsText(): (
  names: readonly string[],
) => string | null {
  const translate = useTranslations("sessions");
  const locale = useLocale();

  return useMemo(() => {
    const listFormat = new Intl.ListFormat(locale, { type: "conjunction" });

    const shortenNames = (names: readonly string[]) => {
      if (names.length <= COMPANION_NAMES_SHOWN_MAX) return names;
      const shownCount = COMPANION_NAMES_SHOWN_MAX - 1;
      return [
        ...names.slice(0, shownCount),
        translate("moreCompanions", { count: names.length - shownCount }),
      ];
    };

    return (names) =>
      names.length === 0
        ? null
        : translate("withCompanions", {
            names: listFormat.format(shortenNames(names)),
          });
  }, [translate, locale]);
}

// "with Jonas, Ona and 3 more": two names and the rest counted.
const COMPANION_NAMES_SHOWN_MAX = 3;

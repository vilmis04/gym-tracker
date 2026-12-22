import * as z from "zod/mini";

import type { Locale } from "./i18n.types";

/** Supported UI languages; Lithuanian is the default (docs/epics/E03-i18n.md). */
export const LOCALES = ["lt", "en"] as const;

export const DEFAULT_LOCALE = "lt";

/** Validates a locale from untrusted input (URL segment, menu value). */
export const localeSchema = z.enum(LOCALES);

/** Language names as their speakers write them; never translated. */
export const LOCALE_NATIVE_NAMES = {
  lt: "Lietuvių",
  en: "English",
} as const satisfies Record<Locale, string>;

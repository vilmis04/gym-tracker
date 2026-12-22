import enMessages from "../../../../messages/en.json";
import ltMessages from "../../../../messages/lt.json";

import type { Locale, Messages } from "./i18n.types";

/**
 * Every locale's messages, for tests; typed against EN, so a key missing in
 * LT fails typecheck. The app loads one locale at a time (`./load-messages`).
 */
export const MESSAGES: Record<Locale, Messages> = {
  en: enMessages,
  lt: ltMessages,
};

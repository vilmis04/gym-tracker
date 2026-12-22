import { createLazyModule } from "@/lib/lazy/create-lazy-module";
import type { LazyModule } from "@/lib/lazy/lazy.types";

import type { Locale, Messages } from "./i18n.types";

/**
 * Loads a locale's messages, so a page only downloads its own language
 * (E10-T03). `app.tsx` waits for them before it renders a page, whose
 * layout reads them with `getMessages()`.
 */
export async function loadMessages(locale: Locale): Promise<void> {
  await MESSAGE_MODULES[locale].load();
}

export function getMessages(locale: Locale): Messages {
  const messages = MESSAGE_MODULES[locale].get();
  if (messages === undefined) {
    throw new Error(`The ${locale} messages haven't loaded.`);
  }
  return messages.default;
}

// Typed against EN, so a key missing in LT fails typecheck.
const MESSAGE_MODULES: Record<Locale, LazyModule<{ default: Messages }>> = {
  en: createLazyModule(() => import("./messages/en")),
  lt: createLazyModule(() => import("./messages/lt")),
};

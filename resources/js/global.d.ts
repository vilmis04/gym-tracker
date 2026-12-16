import type { FORMATS } from "@/lib/i18n/format/formats";
import type { Locale } from "@/lib/i18n/i18n.types";
import type { FlashData, SharedProps } from "@/lib/inertia/shared-props.types";

import type enMessages from "../../messages/en.json";

// use-intl's type-safe locale and message keys: `useLocale()` returns
// "lt" | "en", and `useTranslations("nav")("missing")` fails typecheck. EN
// is the reference file. The named formats too: `format.dateTime(value,
// "nope")` fails.
declare module "use-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof enMessages;
    Formats: typeof FORMATS;
  }
}

// The props every page gets from the server, and the flash data.
declare module "@inertiajs/core" {
  export interface InertiaConfig {
    sharedPageProps: SharedProps;
    flashDataType: FlashData;
  }
}

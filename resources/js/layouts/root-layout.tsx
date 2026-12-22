import { usePage } from "@inertiajs/react";
import * as Sentry from "@sentry/react";
import { type ReactNode, useEffect } from "react";
import { IntlProvider } from "use-intl";

import { PageAnnouncer } from "@/components/common/page/page-announcer";
import { ThemeProvider } from "@/components/common/theme/theme-provider";
import { TimeZoneCookieWriter } from "@/components/common/time-zone/time-zone-cookie-writer";
import { Toaster } from "@/components/ui/toast";
import { FORMATS } from "@/lib/i18n/format/formats";
import { MESSAGES } from "@/lib/i18n/messages";
import { sentryOptions } from "@/lib/sentry/options";

/**
 * Around every page: the language from the `locale` shared prop (an
 * Inertia visit to the other language swaps the messages and `<html
 * lang>`), the theme, the toasts, the announcement of a new page and the time zone
 * cookie. Error tracking
 * starts once, when the server gives a DSN.
 */
export function RootLayout({ children }: { children: ReactNode }) {
  const { locale, timeZone, sentry } = usePage().props;

  useEffect(() => {
    if (sentry.dsn !== "" && !Sentry.isInitialized()) {
      Sentry.init(sentryOptions(sentry));
    }
  }, [sentry]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <IntlProvider
      locale={locale}
      messages={MESSAGES[locale]}
      formats={FORMATS}
      timeZone={timeZone}
    >
      <ThemeProvider>
        {children}
        <PageAnnouncer />
        <Toaster />
        <TimeZoneCookieWriter />
      </ThemeProvider>
    </IntlProvider>
  );
}

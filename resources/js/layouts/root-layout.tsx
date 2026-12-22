import { usePage } from "@inertiajs/react";
import { type ReactNode, useEffect } from "react";
import { IntlProvider } from "use-intl";

import { PageAnnouncer } from "@/components/common/page/page-announcer";
import { ThemeProvider } from "@/components/common/theme/theme-provider";
import { TimeZoneCookieWriter } from "@/components/common/time-zone/time-zone-cookie-writer";
import { Toaster } from "@/components/ui/toast";
import { FORMATS } from "@/lib/i18n/format/formats";
import { getMessages } from "@/lib/i18n/load-messages";
import { startErrorTracking } from "@/lib/sentry/error-reporting";
import { registerServiceWorker } from "@/lib/web-app/register-service-worker";

/**
 * Around every page: the language from the `locale` shared prop (an
 * Inertia visit to the other language swaps the messages and `<html
 * lang>`), the theme, the toasts, the announcement of a new page and the
 * time zone cookie. Error tracking starts once, when the server gives a DSN,
 * and the service worker once the page rests.
 */
export function RootLayout({ children }: { children: ReactNode }) {
  const { props, version } = usePage();
  const { locale, timeZone, sentry } = props;

  useEffect(() => {
    startErrorTracking(sentry);
  }, [sentry]);

  useEffect(() => registerServiceWorker(version), [version]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <IntlProvider
      locale={locale}
      messages={getMessages(locale)}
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

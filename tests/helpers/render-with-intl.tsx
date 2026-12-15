import { render, type RenderOptions } from "@testing-library/react";
import { type ReactElement, type ReactNode } from "react";
import { IntlProvider } from "use-intl";

import { FORMATS } from "@/lib/i18n/format/formats";
import type { Locale } from "@/lib/i18n/i18n.types";
import { DEFAULT_LOCALE } from "@/lib/i18n/locales";
import { MESSAGES } from "@/lib/i18n/messages";

/**
 * Renders a component that uses use-intl (`useTranslations`, `useLocale`)
 * with the real messages of `locale` (default `lt`, like the app), as
 * RootLayout's `IntlProvider` does. No mocking of use-intl needed.
 */
export function renderWithIntl(
  ui: ReactElement,
  {
    locale = DEFAULT_LOCALE,
    ...renderOptions
  }: { locale?: Locale } & RenderOptions = {},
) {
  return render(ui, {
    wrapper: createIntlWrapper(locale),
    ...renderOptions,
  });
}

const createIntlWrapper = (locale: Locale) => {
  const IntlWrapper = ({ children }: { children: ReactNode }) => (
    <IntlProvider
      locale={locale}
      messages={MESSAGES[locale]}
      formats={FORMATS}
      timeZone={TEST_TIME_ZONE}
    >
      {children}
    </IntlProvider>
  );
  return IntlWrapper;
};

// A fixed zone, so date output never depends on the machine running tests.
const TEST_TIME_ZONE = "Europe/Vilnius";

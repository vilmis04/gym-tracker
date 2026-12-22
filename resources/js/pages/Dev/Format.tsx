import { usePage } from "@inertiajs/react";
import { useEffect, useState } from "react";
import { IntlProvider } from "use-intl";

import { FormatSampleList } from "@/features/developer-tools/format/format-sample-list";
import { getFormatSamples } from "@/features/developer-tools/format/format-samples";
import { FORMATS } from "@/lib/i18n/format/formats";
import { useFormat } from "@/lib/i18n/format/use-format";
import { getMessages, loadMessages } from "@/lib/i18n/load-messages";
import { LOCALE_NATIVE_NAMES, LOCALES } from "@/lib/i18n/locales";

/**
 * Formatting presets preview (E03-T03): every `useFormat()` preset in both
 * locales, in the browser's time zone. The header shows the zone the server
 * read from the time zone cookie (Europe/Vilnius before the browser has
 * written it). Gated by the DevPages middleware (handlers/devtools).
 */
export default function FormatPage() {
  const { timeZone } = usePage().props;
  const [areMessagesLoaded, setAreMessagesLoaded] = useState(false);

  // The app loads the page's own language only.
  useEffect(() => {
    void Promise.all(LOCALES.map(loadMessages)).then(() =>
      setAreMessagesLoaded(true),
    );
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-8 px-4 py-8 lg:px-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold">Formatting</h1>
        <p className="text-muted-foreground">
          resources/js/lib/i18n/format; time zone cookie: {timeZone}
        </p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        {areMessagesLoaded &&
          LOCALES.map((locale) => (
            <IntlProvider
              key={locale}
              locale={locale}
              messages={getMessages(locale)}
              formats={FORMATS}
              timeZone={timeZone}
            >
              <div lang={locale}>
                <LocaleFormatSamples label={LOCALE_NATIVE_NAMES[locale]} />
              </div>
            </IntlProvider>
          ))}
      </div>
    </main>
  );
}

const LocaleFormatSamples = ({ label }: { label: string }) => {
  const format = useFormat();
  return <FormatSampleList label={label} samples={getFormatSamples(format)} />;
};

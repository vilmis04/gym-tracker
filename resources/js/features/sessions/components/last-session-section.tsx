import { useId } from "react";
import { useTranslations } from "use-intl";

import { SessionRow } from "./session-row";

import type { LastSessionSectionProps } from "../sessions.types";

/**
 * Home's "Last session" (E09-T02): the latest completed session as History
 * shows it ("5 exercises · with Jonas", "2 PR"), one link to its summary.
 */
export function LastSessionSection({ session }: LastSessionSectionProps) {
  const translate = useTranslations("home");
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1">
      <h2 id={headingId} className="text-sm font-medium text-muted-foreground">
        {translate("lastSession")}
      </h2>
      <ul>
        <SessionRow session={session} tab="history" />
      </ul>
    </section>
  );
}

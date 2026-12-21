import { useId } from "react";
import { useTranslations } from "use-intl";

import { SessionRow } from "./session-row";

import type { UpNextSectionProps } from "../sessions.types";

/**
 * Home's "Up next" (E07-T07): the next planned session as the Upcoming tab
 * shows it (day, title, "07:30 · with Rūta"), one link to its page.
 */
export function UpNextSection({ session }: UpNextSectionProps) {
  const translate = useTranslations("home");
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1">
      <h2 id={headingId} className="text-sm font-medium text-muted-foreground">
        {translate("upNext")}
      </h2>
      <ul>
        <SessionRow session={session} tab="upcoming" />
      </ul>
    </section>
  );
}

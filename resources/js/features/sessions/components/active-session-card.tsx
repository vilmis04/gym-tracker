import { Link } from "@inertiajs/react";
import { useId } from "react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";

import { getSessionPath } from "../session-paths";
import { useCompanionsText } from "./use-companions-text";
import { useSessionDuration } from "./use-session-duration";
import { useSessionTitles } from "./use-session-titles";

import type { ActiveSessionCardProps } from "../sessions.types";

/**
 * Home's active session card (E07-T07), the page's most visible element as
 * on the mock-up: the soft primary card with "Active · 42 min" (following
 * the clock), the title, who the user trains with and a large **Continue**
 * to the session's page. On wider screens **Continue** moves to the right,
 * as on the desktop mock-up.
 */
export function ActiveSessionCard({ session }: ActiveSessionCardProps) {
  const translate = useTranslations("sessions");
  const locale = useLocale();
  const { getTitle } = useSessionTitles();
  const getCompanionsText = useCompanionsText();
  const duration = useSessionDuration(session);
  const companions = getCompanionsText(
    session.companionNames,
    session.deletedCompanionCount,
  );
  const titleId = useId();

  return (
    <Card
      variant="soft"
      role="region"
      aria-labelledby={titleId}
      className="sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 flex-col gap-2 break-words">
        <span className="inline-flex items-center gap-2 text-sm font-medium text-primary">
          <span aria-hidden="true" className="size-2 rounded-full bg-primary" />
          {[translate("statusActive"), duration].join(SEPARATOR)}
        </span>
        <CardTitle as="h2" id={titleId}>
          {getTitle(session)}
        </CardTitle>
        {companions !== null && (
          <p className="text-base text-muted-foreground">{companions}</p>
        )}
      </div>
      <Button size="lg" asChild className="w-full sm:w-auto sm:px-7">
        <Link href={getSessionPath(locale, session.id)}>
          {translate("continue")}
        </Link>
      </Button>
    </Card>
  );
}

const SEPARATOR = " · ";

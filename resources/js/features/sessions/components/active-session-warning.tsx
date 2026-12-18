import { Link } from "@inertiajs/react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";

import { getSessionPath } from "../session-paths";
import { useSessionTitles } from "./use-session-titles";

import type { ActiveSessionWarningProps } from "../sessions.types";

/**
 * The new session form's warning (not a block) when the user is already in
 * an active session, with **Continue** to that session.
 */
export function ActiveSessionWarning({ session }: ActiveSessionWarningProps) {
  const translate = useTranslations("newSession");
  const locale = useLocale();
  const { getTitle } = useSessionTitles();

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm font-medium">{translate("activeWarning")}</p>
        <p className="truncate text-sm text-muted-foreground">
          {getTitle(session)}
        </p>
      </div>
      <Button variant="secondary" size="sm" asChild>
        <Link href={getSessionPath(locale, session.id)}>
          {translate("continueActive")}
        </Link>
      </Button>
    </div>
  );
}

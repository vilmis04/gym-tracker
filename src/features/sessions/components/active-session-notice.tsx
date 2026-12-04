"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import { getSessionPath } from "../session-paths";
import { useSessionTitle } from "./use-session-title";

import type { ActiveSessionNoticeProps } from "../sessions.types";

/**
 * The New session form's warning while the user already has an active
 * session (E07-T02): "You have an active session. Continue it instead?"
 * with **Continue** (its page). Only a warning: the form below still
 * creates a new session.
 */
export function ActiveSessionNotice({ session }: ActiveSessionNoticeProps) {
  const translate = useTranslations("sessions");
  const locale = useLocale();
  const title = useSessionTitle(session);

  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-xl bg-primary-soft p-4.5 sm:flex-row sm:items-center"
    >
      <p className="flex-1">{translate("activeSessionWarning")}</p>
      <Button
        variant="secondary"
        size="sm"
        asChild
        className="self-start sm:self-auto"
      >
        <Link
          href={getSessionPath(locale, session.id)}
          aria-label={translate("continueSession", { title })}
        >
          {translate("continue")}
        </Link>
      </Button>
    </div>
  );
}

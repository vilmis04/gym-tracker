"use client";

import { useTranslations } from "next-intl";

import { useDisplayTimeZone } from "@/lib/i18n/format/use-display-time-zone";

import { getSessionTitle } from "../session-title";

import type { SessionTitleSource } from "../sessions.types";

/**
 * A session's shown title in a client component: its own, or the default
 * for its weekday in the active language and the user's time zone.
 */
export function useSessionTitle(session: SessionTitleSource): string {
  const translate = useTranslations("sessions");
  const timeZone = useDisplayTimeZone();
  return getSessionTitle(session, {
    timeZone,
    getDefaultTitle: (weekday) => translate("defaultTitle", { weekday }),
  });
}

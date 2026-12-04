"use client";

import { useTranslations } from "next-intl";

import { SessionRow } from "./session-row";
import { useSessionRowDetails } from "./use-session-row-details";

import type { UpNextSessionProps } from "../sessions.types";

/**
 * Home's "Up next" (E07-T07): the soonest planned session as a Sessions
 * list row (day, title, "07:30 · with Rūta"), opening its page. Only one:
 * the rest are in Sessions › Upcoming (desktop's week agenda is E09-T05).
 */
export function UpNextSession({ session }: UpNextSessionProps) {
  const translate = useTranslations("home");
  const { describeSession } = useSessionRowDetails();

  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col gap-1">
      <h2 id={HEADING_ID} className="text-sm font-medium text-muted-foreground">
        {translate("upNext")}
      </h2>
      <ul className="flex flex-col">
        <SessionRow session={session} details={describeSession(session)} />
      </ul>
    </section>
  );
}

const HEADING_ID = "home-up-next-heading";

"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { getSessionPath } from "../session-paths";
import { SessionStatusLine } from "./session-status-line";
import { useSessionRowDetails } from "./use-session-row-details";
import { useSessionTitle } from "./use-session-title";

import type { ActiveSessionCardProps } from "../sessions.types";

/**
 * Home's active session (E07-T07), the Home mock-ups' card: the primary
 * tint (`Card variant="soft"`), "Active · 42 min" with a dot, the title,
 * who else is there ("with Jonas and Ona", "Solo") and **Continue** (primary
 * `lg`, full width on phones, beside the text on desktop) to the session
 * page: the most visible thing on Home while a session runs.
 */
export function ActiveSessionCard({ session }: ActiveSessionCardProps) {
  const translate = useTranslations("sessions");
  const locale = useLocale();
  const title = useSessionTitle(session);
  const { describeCompanions } = useSessionRowDetails();

  return (
    <Card
      variant="soft"
      role="region"
      aria-labelledby={TITLE_ID}
      className="px-5 pt-6 pb-5 lg:flex-row lg:items-center lg:justify-between lg:px-7 lg:py-6"
    >
      <div className="flex min-w-0 flex-col gap-2">
        <p className="flex items-center gap-2 text-sm">
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full bg-primary"
          />
          <SessionStatusLine
            session={{ ...session, completedAt: null, isEditable: true }}
          />
        </p>
        <h2 id={TITLE_ID} className="text-xl font-semibold break-words">
          {title}
        </h2>
        <p className="text-muted-foreground">
          {describeCompanions(session.companions)}
        </p>
      </div>
      <Button size="lg" asChild className="w-full shrink-0 lg:w-auto lg:px-7">
        <Link
          href={getSessionPath(locale, session.id)}
          aria-describedby={TITLE_ID}
        >
          {translate("continue")}
        </Link>
      </Button>
    </Card>
  );
}

const TITLE_ID = "home-active-session-title";

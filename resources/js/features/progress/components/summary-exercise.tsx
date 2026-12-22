import { Link } from "@inertiajs/react";
import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";

import { Badge } from "@/components/ui/badge";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { getExercisePath } from "@/features/exercises/library-url";
import { formatSetList } from "@/features/logging/format-sets";
import { getSessionPath } from "@/features/sessions/session-paths";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import { TopSetChange } from "./top-set-change";

import type { SummaryExerciseProps } from "../progress.types";

/**
 * An exercise of a session's summary (E09-T02): its name (a link) with the
 * "PR" chip, then the top set with its change since the attempt before (or
 * "First time"), every set, the volume (bodyweight: total reps), the sets of
 * last time and the note. The numbers are the server's.
 *
 * The date of last time links to that session's page when the reader was in
 * it: not to its summary, as the participant may have left that session.
 */
export function SummaryExercise({
  exercise: {
    exercise,
    sets,
    topSet,
    volumeKg,
    totalReps,
    isBodyweight,
    records,
    note,
    previousAttempt,
    change,
  },
}: SummaryExerciseProps) {
  const translate = useTranslations("progress");
  const translateLogging = useTranslations("logging");
  const translateCount = useTranslations("counts");
  const format = useFormat();
  const locale = useLocale();

  return (
    <li className="flex flex-col gap-1 border-b border-border py-4 first:pt-0 last:border-b-0">
      <h2>
        {/* E09-T03: to the exercise's progress page instead. */}
        <Link
          href={getExercisePath(locale, exercise.id)}
          className={cn(
            "flex min-h-11 items-center gap-2 rounded-sm text-lg font-semibold",
            FOCUS_RING_CLASS_NAME,
          )}
        >
          <span className="min-w-0 break-words">{exercise.displayName}</span>
          {records.length > 0 && (
            <>
              <Badge variant="warning-soft" aria-hidden="true">
                {translateLogging("personalRecordBadge")}
              </Badge>
              <span className="sr-only">
                {`, ${translateLogging("personalRecordLabel")}`}
              </span>
            </>
          )}
          <ChevronRight
            aria-hidden="true"
            size={18}
            strokeWidth={1.5}
            className="ml-auto shrink-0 text-muted-foreground"
          />
        </Link>
      </h2>
      <dl className="grid grid-cols-[minmax(5rem,auto)_1fr] items-baseline gap-x-4 gap-y-2 text-base">
        <dt className={LABEL_CLASS_NAME}>{translate("topSet")}</dt>
        <dd className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="font-medium tabular-nums">
            {isBodyweight
              ? translateCount("reps", { count: topSet.reps })
              : translateLogging("setValues", {
                  weight: format.weight(Number(topSet.weightKg)),
                  reps: topSet.reps,
                })}
          </span>
          {change === null ? (
            <span className="text-sm text-muted-foreground italic">
              {translateLogging("firstTime")}
            </span>
          ) : (
            <TopSetChange change={change} />
          )}
        </dd>
        <dt className={LABEL_CLASS_NAME}>{translate("sets")}</dt>
        <dd className="tabular-nums">
          {formatSetList(sets, format, SET_SEPARATOR)}
        </dd>
        <dt className={LABEL_CLASS_NAME}>
          {translate(isBodyweight ? "totalReps" : "volume")}
        </dt>
        <dd className="tabular-nums">
          {isBodyweight ? totalReps : format.weight(Number(volumeKg))}
        </dd>
        {previousAttempt !== null && (
          <>
            <dt className={LABEL_CLASS_NAME}>{translateLogging("lastTime")}</dt>
            <dd className="text-sm text-muted-foreground tabular-nums">
              {formatSetList(previousAttempt.sets, format, SET_SEPARATOR)}
              <PreviousSessionDate
                sessionId={previousAttempt.sessionId}
                sessionDate={previousAttempt.sessionDate}
                canOpenSession={previousAttempt.canOpenSession}
              />
            </dd>
          </>
        )}
        {note !== null && (
          <>
            <dt className={LABEL_CLASS_NAME}>
              {translateLogging("noteLabel")}
            </dt>
            <dd className="min-w-0 text-sm break-words whitespace-pre-line">
              {note}
            </dd>
          </>
        )}
      </dl>
    </li>
  );
}

function PreviousSessionDate({
  sessionId,
  sessionDate,
  canOpenSession,
}: {
  sessionId: string;
  sessionDate: string;
  canOpenSession: boolean;
}) {
  const translate = useTranslations("logging");
  const format = useFormat();
  const locale = useLocale();
  const date = format.recentDate(new Date(sessionDate));

  if (!canOpenSession) return <span className="block">{date}</span>;
  return (
    <Link
      href={getSessionPath(locale, sessionId)}
      className={cn(
        // 44 px to tap in a 20 px line.
        "-my-3 flex min-h-11 w-fit items-center rounded-sm font-medium text-foreground underline underline-offset-4",
        FOCUS_RING_CLASS_NAME,
      )}
    >
      {date}
      <span className="sr-only">{`, ${translate("openLastSession")}`}</span>
    </Link>
  );
}

const LABEL_CLASS_NAME = "text-sm text-muted-foreground";
const SET_SEPARATOR = " · ";

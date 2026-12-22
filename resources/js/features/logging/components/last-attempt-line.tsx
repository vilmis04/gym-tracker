import { Link } from "@inertiajs/react";
import { ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { getSessionPath } from "@/features/sessions/session-paths";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import { formatSetList } from "../format-sets";

import type { LastAttemptLineProps } from "../logging.types";

/**
 * The reference line of a participant at an exercise (E08-T05, the Session
 * mock-up's "Last time 30×10 · 30×9 · 27.5×8"): muted 14 px with the label
 * in italics and the lifter's shorthand without units, so it never reads as
 * a logged set (18 px medium "82.5 kg × 8" rows). That session's note shows
 * under it as "*Last note* Seat 4" (E08-T06: one line, all of it once
 * opened). It opens to the date and, when the reader was in that session,
 * a link to it.
 * "First time" without one; the line's height is kept while it loads.
 */
export function LastAttemptLine({ lastAttempt }: LastAttemptLineProps) {
  const translate = useTranslations("logging");
  const format = useFormat();
  const locale = useLocale();

  if (lastAttempt.status === "unavailable") return null;
  if (lastAttempt.status === "loading") {
    return (
      <p className={LINE_CLASS_NAME}>
        <span className="sr-only">{translate("lastAttemptLoading")}</span>
      </p>
    );
  }
  const attempt = lastAttempt.lastAttempt;
  if (attempt === null) {
    return (
      <p className={cn(LINE_CLASS_NAME, "italic")}>{translate("firstTime")}</p>
    );
  }

  return (
    <details className="group text-sm text-muted-foreground">
      <summary
        className={cn(
          LINE_CLASS_NAME,
          "cursor-pointer list-none rounded-sm [&::-webkit-details-marker]:hidden",
          FOCUS_RING_CLASS_NAME,
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col py-1">
          <span>
            <span className="italic">{translate("lastTime")}</span>{" "}
            <span className="tabular-nums">
              {formatSetList(attempt.sets, format, " · ")}
            </span>
          </span>
          {attempt.note !== null && (
            <span className="line-clamp-1 break-words whitespace-pre-line group-open:line-clamp-none">
              <span className="italic">{translate("lastNote")}</span>{" "}
              {attempt.note}
            </span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          size={16}
          strokeWidth={1.75}
          className="shrink-0 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="flex flex-col gap-1 pb-2">
        <p>
          {translate("lastAttemptDate", {
            date: format.recentDate(new Date(attempt.sessionDate)),
          })}
        </p>
        {lastAttempt.canOpenSession && (
          <Link
            href={getSessionPath(locale, attempt.sessionId)}
            className={cn(
              "inline-flex min-h-11 items-center self-start rounded-sm font-medium text-foreground underline underline-offset-4",
              FOCUS_RING_CLASS_NAME,
            )}
          >
            {translate("openLastSession")}
          </Link>
        )}
      </div>
    </details>
  );
}

const LINE_CLASS_NAME =
  "flex min-h-11 items-center gap-2 text-sm text-muted-foreground";

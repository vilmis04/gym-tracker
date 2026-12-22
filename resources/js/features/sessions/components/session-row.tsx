import { Link } from "@inertiajs/react";
import { useLocale } from "use-intl";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { cn } from "@/lib/utils/cn";

import { getSessionPath, getSessionSummaryPath } from "../session-paths";
import { useSessionRowText } from "./use-session-row-text";

import type { SessionRowProps } from "../sessions.types";

/**
 * One row of the Sessions page (E07-T03), a plain list row as on the
 * mock-up, not a card: the day (48 px column: short weekday or "Today" over
 * the day of the month), the title, one muted line and a trailing label,
 * all one link to the session's page, or to the reader's summary of a
 * completed one (E09-T02), which links to the page. The day column is hidden from screen
 * readers, which hear the long date instead. `children` (the Invitations
 * tab's Accept / Decline) go below the link, aligned with the title, never
 * inside it.
 *
 * Rows are cheap to keep (`content-visibility: auto`), so a long History
 * scrolls smoothly without a virtualized list.
 */
export function SessionRow({ session, tab, children }: SessionRowProps) {
  const locale = useLocale();
  const getRowText = useSessionRowText();
  const { dayLabel, dayOfMonth, fullDate, title, details, label, isMuted } =
    getRowText(session, tab);

  return (
    <li className="border-b border-border [contain-intrinsic-size:auto_4.5rem] [content-visibility:auto] last:border-b-0">
      <Link
        href={
          session.status === "completed"
            ? getSessionSummaryPath(locale, session.id)
            : getSessionPath(locale, session.id)
        }
        className={cn(
          "flex min-h-18 items-center gap-4 rounded-sm py-3 hover:bg-surface/60",
          FOCUS_RING_CLASS_NAME,
        )}
      >
        <span
          aria-hidden="true"
          title={fullDate}
          className={cn(
            "flex w-14 shrink-0 flex-col gap-0.5",
            isMuted && "text-muted-foreground",
          )}
        >
          <span className="text-xs text-muted-foreground uppercase">
            {dayLabel}
          </span>
          <span className="text-lg font-semibold">{dayOfMonth}</span>
        </span>
        <span className="sr-only">{fullDate}, </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 break-words">
          <span
            className={cn(
              "text-base font-medium",
              isMuted ? "text-muted-foreground" : "text-foreground",
            )}
          >
            {title}
          </span>
          <span className="text-sm text-muted-foreground">
            <span className="sr-only">, </span>
            {details}
          </span>
        </span>
        {label !== null && (
          <span
            className={cn(
              "shrink-0 text-sm font-medium",
              label.isAction ? "text-primary" : "text-muted-foreground",
            )}
          >
            <span className="sr-only">, </span>
            {label.text}
          </span>
        )}
      </Link>
      {children}
    </li>
  );
}

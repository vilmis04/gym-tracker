import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import { getSessionPath } from "../session-paths";
import { getSessionStart } from "../session-start";
import { useSessionTitle } from "./use-session-title";

import type { SessionRowLabel, SessionRowProps } from "../sessions.types";

/**
 * A row of the Sessions page's lists (E07-T03), a plain row as on the
 * Sessions mock-up, not a card: the whole row links to the session page.
 * A 48 px date column (short weekday over the day; the full date for screen
 * readers), the title (or the default for its weekday), one muted line
 * (`details`) and at most one trailing label: **Continue** in the primary
 * color, "Cancelled" muted. A cancelled session's row is muted. `actions`
 * (an invitation's Decline / Accept, E07-T04) go under the link, never
 * inside it.
 */
export function SessionRow({
  session,
  details,
  label,
  actions,
}: SessionRowProps) {
  const locale = useLocale();
  const translate = useTranslations("sessions");
  const format = useFormat();
  const title = useSessionTitle(session);
  const start = getSessionStart(session);
  const isCancelled = session.status === "cancelled";

  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        href={getSessionPath(locale, session.id)}
        className={cn(
          "flex min-h-18 items-center gap-4 rounded-md py-3 text-foreground",
          FOCUS_RING_CLASS_NAME,
        )}
      >
        <time
          dateTime={start.toISOString()}
          className="flex w-12 shrink-0 flex-col gap-0.5"
        >
          <span className="sr-only">{format.date(start)}</span>
          <span
            aria-hidden="true"
            className="text-xs text-muted-foreground uppercase"
          >
            {format.weekdayShort(start)}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "text-lg leading-6 font-semibold",
              isCancelled && "text-muted-foreground",
            )}
          >
            {format.dayOfMonth(start)}
          </span>
        </time>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={cn(
              "truncate font-medium",
              isCancelled && "text-muted-foreground",
            )}
          >
            {title}
          </span>
          <span className="truncate text-sm text-muted-foreground">
            {details}
          </span>
        </span>
        {label !== undefined && (
          <span
            className={cn("shrink-0 text-sm font-medium", LABELS[label].tone)}
          >
            {translate(LABELS[label].key)}
          </span>
        )}
      </Link>
      {actions}
    </li>
  );
}

const LABELS = {
  continue: { key: "continue", tone: "text-primary" },
  cancelled: { key: "statusCancelled", tone: "text-muted-foreground" },
} as const satisfies Record<SessionRowLabel, { key: string; tone: string }>;

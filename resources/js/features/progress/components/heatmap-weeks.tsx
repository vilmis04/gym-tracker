import { Link } from "@inertiajs/react";
import { memo } from "react";
import { useLocale } from "use-intl";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useSessionTitles } from "@/features/sessions/components/use-session-titles";
import { getListedSessionPath } from "@/features/sessions/session-paths";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import { parseCalendarDay } from "../activity-heatmap";
import { useActivityDayText } from "./use-activity-day-text";

import type {
  ActivityLevel,
  HeatmapDayMarkProps,
  HeatmapWeeksProps,
} from "../progress.types";

/**
 * The heatmap's weekday names and week columns, with the month's name above
 * the week it starts in. Memoized: the tooltip changes on every move of the
 * pointer, these 371 squares don't.
 */
export const HeatmapWeeks = memo(function HeatmapWeeks({
  weeks,
  tabStop,
  isFiltered,
}: HeatmapWeeksProps) {
  const format = useFormat({ fixedTimeZone: "UTC" });
  const [firstWeek] = weeks;

  return (
    <>
      <div
        aria-hidden="true"
        className="sticky -left-1 z-10 -ml-1 flex w-9 shrink-0 flex-col gap-1 bg-background pl-1 text-xs text-muted-foreground lg:gap-0.5 xl:gap-[3px]"
      >
        <span className="h-5" />
        {firstWeek?.days.map(({ date }, index) => (
          <span key={date} className="flex min-h-0 flex-1 items-center">
            {/* Every other one: they are closer than their text is tall. */}
            {index % 2 === 0 && (
              <span className="leading-none">
                {format.shortWeekday(parseCalendarDay(date))}
              </span>
            )}
          </span>
        ))}
      </div>
      {weeks.map(({ date, isMonthStart, days }) => (
        <div
          key={date}
          className="flex w-5 shrink-0 flex-col gap-1 lg:w-auto lg:min-w-0 lg:flex-1 lg:gap-0.5 xl:gap-[3px]"
        >
          <span
            aria-hidden="true"
            className="h-5 w-0 text-xs whitespace-nowrap text-muted-foreground"
          >
            {isMonthStart &&
              format.shortMonth(parseCalendarDay(days.at(-1)?.date ?? date))}
          </span>
          {days.map((day) => (
            <HeatmapDayMark
              key={day.date}
              day={day}
              isTabStop={day.date === tabStop}
              isFiltered={isFiltered}
            />
          ))}
        </div>
      ))}
    </>
  );
});

/**
 * A square: a link to the day's session, or for several a button that lists
 * them. Days without a session are only drawn.
 */
const HeatmapDayMark = ({
  day,
  isTabStop,
  isFiltered,
}: HeatmapDayMarkProps) => {
  const locale = useLocale();
  const format = useFormat();
  const { getTitle } = useSessionTitles();
  const { formatDay, describeActivity } = useActivityDayText({ isFiltered });
  const { date, activity, level } = day;
  const className = cn(
    "relative block aspect-square w-full rounded-[25%] forced-color-adjust-none",
    LEVEL_CLASS_NAMES[level],
  );

  if (activity === null) {
    return <span aria-hidden="true" data-date={date} className={className} />;
  }

  const markProps = {
    "data-date": date,
    "aria-label": `${formatDay(day)}, ${describeActivity(day)}`,
    tabIndex: isTabStop ? 0 : -1,
    className: cn(
      className,
      // Takes the gaps between the squares too.
      "cursor-pointer before:absolute before:-inset-0.5 hover:outline-2 hover:outline-ring",
      FOCUS_RING_CLASS_NAME,
      "focus-visible:outline-offset-1",
    ),
  };
  const [firstSession] = activity.sessions;

  if (activity.sessions.length === 1 && firstSession !== undefined) {
    return (
      <Link {...markProps} href={getListedSessionPath(locale, firstSession)} />
    );
  }

  return (
    <Popover>
      <PopoverTrigger {...markProps} />
      <PopoverContent
        aria-label={formatDay(day)}
        collisionPadding={16}
        className="w-64 p-2"
      >
        <p className="px-2 py-1 text-sm font-medium text-muted-foreground">
          {formatDay(day)}
        </p>
        <ul>
          {activity.sessions.map((session) => (
            <li key={session.id}>
              <Link
                href={getListedSessionPath(locale, session)}
                className={cn(
                  "flex min-h-11 items-center justify-between gap-3 rounded-sm px-2 py-1 text-base hover:bg-accent",
                  FOCUS_RING_CLASS_NAME,
                )}
              >
                <span className="min-w-0 break-words">{getTitle(session)}</span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {format.time(
                    new Date(session.startedAt ?? session.scheduledAt),
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
};

const LEVEL_CLASS_NAMES: Record<ActivityLevel, string> = {
  0: "bg-surface",
  1: "bg-heatmap-1",
  2: "bg-heatmap-2",
  3: "bg-heatmap-3",
  4: "bg-heatmap-4",
  unmatched: "border-2 border-heatmap-1",
};

import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useTranslations } from "use-intl";

import { cn } from "@/lib/utils/cn";

import { buildHeatmapWeeks } from "../activity-heatmap";
import { HeatmapWeeks } from "./heatmap-weeks";
import { useActivityDayText } from "./use-activity-day-text";

import type { ActivityHeatmapProps, HeatmapTooltip } from "../progress.types";

/**
 * The last 12 months, a square per day and a column per week (E09-T05), on
 * the progress overview and desktop Home. A darker square (lighter in the
 * dark theme) is a day of more volume; pressing one opens its session.
 *
 * With a tag filter the volumes are of the matching exercises, and a day of
 * other training is only outlined.
 *
 * From 1024 px the weeks share the width. Below that they keep 24 px each,
 * enough to tap, and scroll sideways from today.
 *
 * It is one Tab stop (a toolbar): the arrow keys, Home and End move between training
 * days, which are the only squares with a name. The tooltip only repeats
 * that name, for the pointer and the keyboard's focus.
 */
export function ActivityHeatmap({
  calendar,
  isFiltered = false,
}: ActivityHeatmapProps) {
  const translate = useTranslations("progress");
  const headingId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const { formatDay, describeActivity } = useActivityDayText({
    isFiltered,
  });
  const [focusedDate, setFocusedDate] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<HeatmapTooltip | null>(null);
  const weeks = useMemo(() => buildHeatmapWeeks(calendar), [calendar]);
  const dayByDate = useMemo(
    () =>
      new Map(weeks.flatMap(({ days }) => days).map((day) => [day.date, day])),
    [weeks],
  );
  const matchingDayCount = calendar.days.filter(
    ({ isMatch }) => isMatch,
  ).length;
  const hideTooltip = () => setTooltip(null);

  const showTooltip = (target: EventTarget) => {
    const container = containerRef.current;
    const square = findSquare(target);
    const day = dayByDate.get(square?.dataset.date ?? "");
    if (container === null || square === null || day === undefined) {
      hideTooltip();
      return;
    }
    const bounds = container.getBoundingClientRect();
    const { left, width, top } = square.getBoundingClientRect();
    const center = left + width / 2 - bounds.left;
    setTooltip({
      day,
      left: Math.max(
        TOOLTIP_HALF_WIDTH_PX,
        Math.min(center, bounds.width - TOOLTIP_HALF_WIDTH_PX),
      ),
      top: top - bounds.top,
    });
  };

  const handlePointerOver = ({ pointerType, target }: PointerEvent) => {
    // A tap opens the day at once.
    if (pointerType !== "touch") showTooltip(target);
  };

  const handleFocus = ({ target }: FocusEvent) => {
    const date = findSquare(target)?.dataset.date;
    if (date === undefined) return;
    setFocusedDate(date);
    if (target.matches(":focus-visible")) showTooltip(target);
  };

  const moveFocus = (event: KeyboardEvent<HTMLElement>) => {
    const move = KEY_MOVES[event.key];
    if (move === undefined) return;
    const marks = [
      ...event.currentTarget.querySelectorAll<HTMLElement>("a, button"),
    ];
    const index = marks.findIndex((mark) => mark === event.target);
    // Also a key pressed in a day's list of sessions, which React sends here.
    if (index === -1) return;
    event.preventDefault();
    marks.at(clampIndex(move(index, marks.length), marks.length))?.focus();
  };

  // Today is on the right, out of sight on a phone.
  const scrollToToday = useCallback((element: HTMLDivElement | null) => {
    if (element !== null) element.scrollLeft = element.scrollWidth;
  }, []);

  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col gap-3"
    >
      <h2 id={headingId} className="text-sm font-medium text-muted-foreground">
        {translate("activityHeading")}
      </h2>
      <div ref={containerRef} className="relative">
        <div
          ref={scrollToToday}
          onScroll={hideTooltip}
          // The padding leaves room for the focus ring, which the scroll
          // container would cut off, and a focused day scrolls clear of the
          // weekday names.
          className="-m-1 scroll-pl-10 overflow-x-auto p-1 lg:overflow-visible"
        >
          <div
            role="toolbar"
            aria-label={translate("activityMarks")}
            onKeyDown={moveFocus}
            onFocus={handleFocus}
            onBlur={hideTooltip}
            onPointerOver={handlePointerOver}
            onPointerLeave={hideTooltip}
            className="flex w-max gap-1 lg:w-full lg:gap-0.5 xl:gap-[3px]"
          >
            <HeatmapWeeks
              weeks={weeks}
              tabStop={focusedDate ?? calendar.days.at(-1)?.date}
              isFiltered={isFiltered}
            />
          </div>
        </div>
        {tooltip !== null && (
          <div
            aria-hidden="true"
            style={{ left: tooltip.left, top: tooltip.top - TOOLTIP_GAP_PX }}
            className="pointer-events-none absolute z-20 flex w-max max-w-55 -translate-x-1/2 -translate-y-full flex-col rounded-md border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-overlay"
          >
            <span className="font-semibold">
              {describeActivity(tooltip.day)}
            </span>
            <span className="text-muted-foreground">
              {formatDay(tooltip.day)}
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-muted-foreground">
        <span>
          {isFiltered
            ? translate("matchingTrainingDays", {
                matchingCount: matchingDayCount,
                count: calendar.days.length,
              })
            : translate("trainingDays", { count: calendar.days.length })}
        </span>
        {/* Each training day's name says its volume. */}
        <span
          aria-hidden="true"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 whitespace-nowrap"
        >
          <span className="flex items-center gap-1.5">
            <span className={cn(LEGEND_SQUARE_CLASS_NAME, "bg-surface")} />
            <span>{translate("activityNone")}</span>
          </span>
          {isFiltered && (
            <span className="flex items-center gap-1.5">
              <span
                className={cn(
                  LEGEND_SQUARE_CLASS_NAME,
                  "border-2 border-heatmap-1",
                )}
              />
              <span>{translate("activityUnmatched")}</span>
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span>{translate("activityLess")}</span>
            {LEGEND_LEVEL_CLASS_NAMES.map((className) => (
              <span
                key={className}
                className={cn(LEGEND_SQUARE_CLASS_NAME, className)}
              />
            ))}
            <span>{translate("activityMore")}</span>
          </span>
        </span>
      </div>
    </section>
  );
}

const findSquare = (target: EventTarget) =>
  target instanceof Element ? target.closest<HTMLElement>("[data-date]") : null;

const clampIndex = (index: number, count: number) =>
  Math.max(0, Math.min(index, count - 1));

const moveBack = (index: number) => index - 1;
const moveForward = (index: number) => index + 1;

/** Between training days, which are in time order. */
const KEY_MOVES: Partial<
  Record<string, (index: number, count: number) => number>
> = {
  ArrowLeft: moveBack,
  ArrowUp: moveBack,
  ArrowRight: moveForward,
  ArrowDown: moveForward,
  Home: () => 0,
  End: (_index, count) => count - 1,
};

/** Half of about the widest tooltip, so it stays inside the page. */
const TOOLTIP_HALF_WIDTH_PX = 110;
const TOOLTIP_GAP_PX = 6;

const LEGEND_SQUARE_CLASS_NAME =
  "size-3 rounded-[25%] forced-color-adjust-none";
const LEGEND_LEVEL_CLASS_NAMES = [
  "bg-heatmap-1",
  "bg-heatmap-2",
  "bg-heatmap-3",
  "bg-heatmap-4",
];

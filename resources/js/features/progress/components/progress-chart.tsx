import { router } from "@inertiajs/react";
import { type MouseEvent, useMemo } from "react";
import {
  CartesianGrid,
  DefaultZIndexes,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
  useXAxisScale,
  useYAxisScale,
  XAxis,
  YAxis,
  ZIndexLayer,
} from "recharts";
import { useLocale, useTranslations } from "use-intl";

import { formatSetList } from "@/features/logging/format-sets";
import { getSessionSummaryPath } from "@/features/sessions/session-paths";
import { useFormat } from "@/lib/i18n/format/use-format";

import { METRIC_MESSAGE_KEYS, RANGE_MESSAGE_KEYS } from "./progress-messages";
import { isRepsMetric, useMetricFormat } from "./use-metric-format";

import type { ProgressChartProps, ProgressPoint } from "../progress.types";

/**
 * The metric over time (E09-T03), by date, so a break shows as a gap. The y
 * axis fits the values instead of starting at 0: 80 → 82.5 kg is progress
 * and has to show. Personal records are larger ochre diamonds, told apart by
 * shape and size as well as color. The tooltip follows the pointer or finger;
 * pressing a point opens that session's summary.
 *
 * To assistive technology and the keyboard the chart is one image with a
 * summary: the history below it lists every session with the same values
 * and links.
 */
export function ProgressChart({
  metric,
  range,
  points,
  change,
}: ProgressChartProps) {
  const translate = useTranslations("progress");
  const format = useFormat();
  const { formatValue } = useMetricFormat(metric);
  const timeTicks = useMemo(() => getTimeTicks(points), [points]);
  const formatTimeTick =
    getTimeSpan(points) > MONTH_AXIS_MIN_SPAN_MS
      ? format.shortMonthYear
      : format.shortMonthDay;

  return (
    <figure className="flex flex-col gap-3">
      <div
        role="img"
        aria-label={translate("chartLabel", {
          metric: translate(METRIC_MESSAGE_KEYS[metric]),
          range: translate(RANGE_MESSAGE_KEYS[range]),
          from: formatValue(change.from),
          to: formatValue(change.to),
          best: formatValue(Math.max(...points.map(({ value }) => value))),
          count: points.length,
        })}
        className="h-56 touch-pan-y select-none lg:h-80"
      >
        <ResponsiveContainer>
          <LineChart
            data={points}
            margin={CHART_MARGIN}
            // The history is the keyboard's way in (see above).
            accessibilityLayer={false}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="time"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              ticks={timeTicks}
              tickFormatter={formatTimeTick}
              interval="preserveStartEnd"
              minTickGap={12}
              tick={AXIS_TICK_STYLE}
              tickLine={false}
              tickMargin={10}
              // The grid's lowest line is the axis; its own would cross the
              // marks on it.
              axisLine={false}
            />
            <YAxis
              width="auto"
              domain={["auto", "auto"]}
              tickCount={4}
              niceTicks="snap125"
              allowDecimals={!isRepsMetric(metric)}
              tickFormatter={format.weightValue}
              tick={AXIS_TICK_STYLE}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: "var(--input)" }}
              content={({ active, activeIndex }) => (
                <ProgressTooltip
                  active={active}
                  point={points[Number(activeIndex)]}
                  formatValue={formatValue}
                />
              )}
            />
            <Line
              dataKey="value"
              type="linear"
              stroke="var(--chart-1)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
            {/* Over the tooltip's line too, which would take the presses. */}
            <ZIndexLayer zIndex={DefaultZIndexes.activeDot}>
              <ProgressPoints points={points} />
            </ZIndexLayer>
          </LineChart>
        </ResponsiveContainer>
      </div>
      {points.some(({ isRecord }) => isRecord) && (
        <figcaption className="flex items-center gap-2 text-sm text-muted-foreground">
          <svg aria-hidden="true" width={14} height={14} viewBox="-7 -7 14 14">
            <path d={RECORD_MARK_PATH} fill="var(--chart-4)" />
          </svg>
          {translate("personalRecord")}
        </figcaption>
      )}
    </figure>
  );
}

const ProgressTooltip = ({
  active,
  point,
  formatValue,
}: {
  active: TooltipContentProps["active"];
  point: ProgressPoint | undefined;
  formatValue: (value: number) => string;
}) => {
  const translate = useTranslations("progress");
  const format = useFormat();
  if (!active || point === undefined) return null;

  const { attempt, time, value, isRecord } = point;
  return (
    <div className="shadow-md flex max-w-56 flex-col gap-0.5 rounded-md border border-border bg-popover px-3 py-2 text-sm text-popover-foreground">
      <span className="text-base font-semibold tabular-nums">
        {formatValue(value)}
      </span>
      <span className="text-muted-foreground">{format.recentDate(time)}</span>
      <span className="break-words whitespace-normal tabular-nums">
        {formatSetList(attempt.sets, format)}
      </span>
      {isRecord && (
        <span className="font-medium">{translate("personalRecord")}</span>
      )}
    </div>
  );
};

/**
 * The marks, each with a larger area to press. On a phone those areas
 * overlap, so a press opens the session whose mark is the closest, not the
 * one that happens to be on top.
 */
const ProgressPoints = ({ points }: { points: readonly ProgressPoint[] }) => {
  const locale = useLocale();
  const getX = useXAxisScale();
  const getY = useYAxisScale();
  if (getX === undefined || getY === undefined) return null;

  const marks = points.map((point) => ({
    ...point,
    x: getX(point.time) ?? 0,
    y: getY(point.value) ?? 0,
  }));

  const openClosest = ({
    currentTarget,
    clientX,
    clientY,
  }: MouseEvent<SVGCircleElement>) => {
    const chart = currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (chart === undefined) return;
    const getDistance = ({ x, y }: { x: number; y: number }) =>
      Math.hypot(clientX - chart.left - x, clientY - chart.top - y);
    const { attempt } = marks.reduce((closest, mark) =>
      getDistance(mark) < getDistance(closest) ? mark : closest,
    );
    if (attempt.canOpenSession) {
      router.visit(getSessionSummaryPath(locale, attempt.sessionId));
    }
  };

  // Records and the areas to press go over every other mark.
  return (
    <g>
      {marks.map(({ attempt, x, y, isRecord }) =>
        isRecord ? null : (
          <circle
            key={attempt.sessionId}
            cx={x}
            cy={y}
            r={points.length > MANY_POINTS_COUNT ? 2 : 3.5}
            fill="var(--chart-1)"
          />
        ),
      )}
      {marks.map(({ attempt, x, y, isRecord }) =>
        isRecord ? (
          <path
            key={attempt.sessionId}
            d={RECORD_MARK_PATH}
            transform={`translate(${x} ${y})`}
            fill="var(--chart-4)"
            stroke="var(--background)"
            strokeWidth={2}
            paintOrder="stroke"
          />
        ) : null,
      )}
      {marks.map(({ attempt, x, y }) => (
        <circle
          key={attempt.sessionId}
          cx={x}
          cy={y}
          r={PRESS_RADIUS_PX}
          fill="transparent"
          className={attempt.canOpenSession ? "cursor-pointer" : undefined}
          onClick={openClosest}
        />
      ))}
    </g>
  );
};

const getTimeSpan = (points: readonly ProgressPoint[]) =>
  (points.at(-1)?.time ?? 0) - (points.at(0)?.time ?? 0);

/** Up to four dates, evenly spread from the first session to the last. */
const getTimeTicks = (points: readonly ProgressPoint[]) => {
  const start = points.at(0)?.time ?? 0;
  const span = getTimeSpan(points);
  // A day apart at least, or the same date would show twice.
  const intervalCount = Math.min(3, Math.max(1, Math.floor(span / DAY_MS)));
  return Array.from(
    { length: intervalCount + 1 },
    (_tick, i) => start + (span * i) / intervalCount,
  );
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** From about ten months the axis says months with their year. */
const MONTH_AXIS_MIN_SPAN_MS = 300 * DAY_MS;

const MANY_POINTS_COUNT = 40;
const PRESS_RADIUS_PX = 18;
const RECORD_MARK_PATH = "M0 -6.5L6.5 0L0 6.5L-6.5 0Z";

const CHART_MARGIN = { top: 12, right: 24, bottom: 4, left: 0 };
const AXIS_TICK_STYLE = { fill: "var(--muted-foreground)", fontSize: 12 };

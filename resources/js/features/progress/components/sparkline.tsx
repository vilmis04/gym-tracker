import { cn } from "@/lib/utils/cn";

import type { SparklineProps } from "../progress.types";

/**
 * A tiny line of an exercise's last sessions, ending in a dot (E09-T05).
 * Plain SVG: Recharts stays out of this page. Its lowest and highest value
 * fill the height, and equal ones run through the middle. Hidden from screen
 * readers; the row says the same in words.
 */
export function Sparkline({ values, className }: SparklineProps) {
  const lowest = Math.min(...values);
  const spread = Math.max(...values) - lowest;
  const points = values.map((value, index) => ({
    x:
      values.length === 1
        ? WIDTH - INSET
        : INSET + (index / (values.length - 1)) * (WIDTH - 2 * INSET),
    y:
      spread === 0
        ? HEIGHT / 2
        : HEIGHT - INSET - ((value - lowest) / spread) * (HEIGHT - 2 * INSET),
  }));
  const last = points.at(-1);

  return (
    <svg
      aria-hidden="true"
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className={cn("shrink-0", className)}
    >
      <polyline
        points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
        fill="none"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-chart-1"
      />
      {last !== undefined && (
        <circle
          cx={last.x}
          cy={last.y}
          r={DOT_RADIUS}
          className="fill-chart-1"
        />
      )}
    </svg>
  );
}

const WIDTH = 72;
const HEIGHT = 32;
const DOT_RADIUS = 4;
/** Keeps the dot inside. */
const INSET = 5;

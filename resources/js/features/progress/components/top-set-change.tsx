import { ArrowDown, ArrowUp, Equal } from "lucide-react";
import { useTranslations } from "use-intl";

import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import type { TopSetChangeProps } from "../progress.types";

/**
 * How the top set changed since the attempt before (E09-T02): "↑ 2.5 kg",
 * "↓ 1 rep" when the weight is the same (always so for bodyweight sets), or
 * "= Same". The arrow and color are muted and never alone: screen readers
 * hear "Up 2.5 kg from last time".
 */
export function TopSetChange({
  change: { topSetWeightKg, topSetReps },
}: TopSetChangeProps) {
  const translate = useTranslations("progress");
  const translateCount = useTranslations("counts");
  const format = useFormat();
  const weightChange = Number(topSetWeightKg);
  const difference = weightChange === 0 ? topSetReps : weightChange;

  if (difference === 0) {
    return (
      <span className={cn(CHANGE_CLASS_NAME, "text-muted-foreground")}>
        <Equal
          aria-hidden="true"
          size={16}
          strokeWidth={1.75}
          className="self-center"
        />
        <span aria-hidden="true">{translate("noChange")}</span>
        <span className="sr-only">{translate("noChangeLabel")}</span>
      </span>
    );
  }

  const isIncrease = difference > 0;
  const Arrow = isIncrease ? ArrowUp : ArrowDown;
  const size = Math.abs(difference);
  const value =
    weightChange === 0
      ? translateCount("reps", { count: size })
      : format.weight(size);
  return (
    <span
      className={cn(
        CHANGE_CLASS_NAME,
        isIncrease ? "text-primary" : "text-destructive",
      )}
    >
      <Arrow
        aria-hidden="true"
        size={16}
        strokeWidth={1.75}
        className="self-center"
      />
      <span aria-hidden="true">{value}</span>
      <span className="sr-only">
        {translate(isIncrease ? "increase" : "decrease", { change: value })}
      </span>
    </span>
  );
}

const CHANGE_CLASS_NAME =
  "inline-flex items-baseline gap-1 text-sm font-medium whitespace-nowrap tabular-nums";

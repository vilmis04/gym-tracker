"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef } from "react";

import { Button } from "@/components/ui/button";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import {
  parseDateTimeLocalValue,
  toDateTimeLocalValue,
} from "../date-time-local";
import { useCurrentMinute } from "./use-current-minute";

import type { WhenFieldProps } from "../sessions.types";

/**
 * The New session form's **When** (E07-T02). By default a 56 px filled row
 * "Now · Tuesday 18:05" with a chevron, as on the mock-up; tapping it (or
 * **Plan for later** while it is still "now") calls `onOpenPicker`, and the
 * browser's date and time picker replaces it, with **Back to now** under it.
 * The picker opens at once where the browser allows it (`showPicker()`);
 * the field gets focus either way.
 */
export function WhenField({
  scheduledAt,
  isPickerShown,
  onScheduledAtChange,
  onOpenPicker,
  onBackToNow,
  error,
}: WhenFieldProps) {
  const translate = useTranslations("sessions");
  const format = useFormat();
  const currentMinute = useCurrentMinute();
  const labelId = useId();
  const valueId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const wasPickerShownRef = useRef(isPickerShown);

  useEffect(() => {
    const wasPickerShown = wasPickerShownRef.current;
    wasPickerShownRef.current = isPickerShown;
    if (!isPickerShown || wasPickerShown) return;
    const input = inputRef.current;
    input?.focus();
    try {
      input?.showPicker();
    } catch {
      // Not supported, or not allowed without a fresh tap: focus is enough.
    }
  }, [isPickerShown]);

  if (isPickerShown) {
    return (
      <div className="flex flex-col gap-1">
        <FormField label={translate("when")} error={error}>
          <Input
            ref={inputRef}
            type="datetime-local"
            value={
              scheduledAt === null ? "" : toDateTimeLocalValue(scheduledAt)
            }
            min={
              currentMinute === null
                ? undefined
                : toDateTimeLocalValue(currentMinute)
            }
            onChange={(event) =>
              onScheduledAtChange(parseDateTimeLocalValue(event.target.value))
            }
          />
        </FormField>
        <Button
          variant="ghost"
          size="sm"
          onClick={onBackToNow}
          className="-ml-4 self-start text-muted-foreground"
        >
          {translate("backToNow")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <span
        id={labelId}
        className="text-sm font-medium text-muted-foreground select-none"
      >
        {translate("when")}
      </span>
      <button
        type="button"
        aria-labelledby={`${labelId} ${valueId}`}
        onClick={onOpenPicker}
        className={cn(
          "flex h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-lg bg-surface px-4 text-left text-base text-foreground",
          FOCUS_RING_CLASS_NAME,
        )}
      >
        <span id={valueId} className="truncate">
          {currentMinute === null
            ? translate("whenNow")
            : translate("whenNowAt", {
                time: format.weekdayTime(currentMinute),
              })}
        </span>
        <ChevronDown
          aria-hidden="true"
          size={18}
          strokeWidth={1.5}
          className="shrink-0 text-muted-foreground"
        />
      </button>
    </div>
  );
}

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import { toDateTimeLocalValue } from "../date-time-local";

import type { WhenFieldProps } from "../sessions.types";

/**
 * **When** of the new session form: "Now · Tuesday 18:05" as on the
 * mock-up until the user picks a time; tapping it (or **Plan for later**)
 * turns it into the browser's date and time picker, with **Use now** to go
 * back. Editing a planned session's time (E07-T05) has no **Use now**
 * (`canUseNow={false}`): starting it is **Start session**.
 */
export function WhenField({
  value,
  onChange,
  now,
  error,
  canUseNow = true,
}: WhenFieldProps) {
  const translate = useTranslations("newSession");
  const format = useFormat();
  const labelId = useId();
  const valueId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const nowButtonRef = useRef<HTMLButtonElement>(null);
  const isNow = value === null;
  const wasNowRef = useRef(isNow);

  // Focus follows the switch, so keyboard and screen reader users land on
  // the control that replaced the one they used.
  useEffect(() => {
    if (wasNowRef.current === isNow) return;
    wasNowRef.current = isNow;
    if (isNow) {
      nowButtonRef.current?.focus();
      return;
    }
    const input = inputRef.current;
    input?.focus();
    try {
      input?.showPicker();
    } catch {
      // Not every browser opens the picker from script; the field is focused.
    }
  }, [isNow]);

  // A refused time takes focus, so its error under the field is read out.
  useEffect(() => {
    if (error !== null) inputRef.current?.focus();
  }, [error]);

  if (isNow) {
    return (
      <div className="flex flex-col gap-2.5">
        <span
          id={labelId}
          className="text-sm font-medium text-muted-foreground select-none"
        >
          {translate("when")}
        </span>
        <button
          ref={nowButtonRef}
          type="button"
          aria-labelledby={`${labelId} ${valueId}`}
          onClick={() => onChange(toDateTimeLocalValue(now))}
          className={cn(
            "flex h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-lg bg-surface px-4 text-left text-base text-foreground",
            FOCUS_RING_CLASS_NAME,
          )}
        >
          <span id={valueId} className="truncate">
            {translate("whenNow", { time: format.weekdayTime(now) })}
          </span>
          <ChevronDown
            aria-hidden="true"
            size={20}
            strokeWidth={1.5}
            className="shrink-0 text-muted-foreground"
          />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <FormField label={translate("when")} error={error}>
        <Input
          ref={inputRef}
          type="datetime-local"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required
        />
      </FormField>
      {canUseNow && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onChange(null)}
          className="self-start text-muted-foreground"
        >
          {translate("useNow")}
        </Button>
      )}
    </div>
  );
}

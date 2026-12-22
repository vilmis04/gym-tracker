import { Check } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/components/ui/use-media-query";
import { useFormat } from "@/lib/i18n/format/use-format";

import { toWeightKg } from "../next-set-defaults";
import { SetStepperFields } from "./set-stepper-fields";

import type { AddSetFormProps, SetDraft } from "../logging.types";

/**
 * The **Add set** row (E08-T04): weight and reps steppers over a primary
 * **✓ Add set**. The steppers show `defaults` (the previous set, E08-T05:
 * the last attempt) until changed, so a set like the last one is one tap,
 * and a heavier one + then Add. After adding they follow the defaults again.
 * Without a weight, Add moves to its field and asks for one (0 for bodyweight). The added set is
 * announced, and the row is kept in view as the list above it grows.
 */
export function AddSetForm({
  defaults,
  nextSetNumber,
  participantName,
  onAdd,
  layout,
}: AddSetFormProps) {
  const translate = useTranslations("logging");
  // What the user changed; `null` follows `defaults`.
  const [draft, setDraft] = useState<SetDraft | null>(null);
  const [isWeightMissing, setIsWeightMissing] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const format = useFormat();
  const shouldReduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const shown = draft ?? defaults;

  // The new set pushed the row down: bring it back above the bar.
  useEffect(() => {
    if (announcement === "") return;
    formRef.current?.scrollIntoView({
      block: "nearest",
      behavior: shouldReduceMotion ? "auto" : "smooth",
    });
  }, [announcement, shouldReduceMotion]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (shown.weightKg === null) {
      setIsWeightMissing(true);
      // The weight field, whose error is read with it.
      formRef.current?.querySelector("input")?.focus();
      return;
    }
    onAdd({ weightKg: toWeightKg(shown.weightKg), reps: shown.reps });
    setAnnouncement(
      translate("setAdded", {
        number: nextSetNumber,
        values: translate("setValues", {
          weight: format.weight(shown.weightKg),
          reps: shown.reps,
        }),
      }),
    );
    setDraft(null);
    setIsWeightMissing(false);
  };

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      aria-label={translate("addSetFor", { name: participantName })}
      className="flex flex-col gap-3"
    >
      <SetStepperFields
        draft={shown}
        onChange={(changed) => {
          setDraft(changed);
          if (changed.weightKg !== null) setIsWeightMissing(false);
        }}
        weightError={isWeightMissing ? translate("weightRequired") : null}
        isOnSurface={layout === "column"}
      />
      <Button type="submit" size={layout === "card" ? "lg" : "md"}>
        <Check aria-hidden="true" size={20} strokeWidth={2} />
        {translate("addSet", { number: nextSetNumber })}
      </Button>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </form>
  );
}

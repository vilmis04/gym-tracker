import { useTranslations } from "use-intl";

import { FormField } from "@/components/ui/form-field";
import { NumberStepper } from "@/components/ui/number-stepper/number-stepper";
import { NUMBER_STEPPER_PRESETS } from "@/components/ui/number-stepper/number-stepper-presets";
import { cn } from "@/lib/utils/cn";

import type { SetStepperFieldsProps } from "../logging.types";

/**
 * The weight (±2.5 kg) and reps (±1) steppers of a set, side by side: the
 * Add set row and an inline edit. The weight may be empty ("—") until
 * chosen; `weightError` says it is needed.
 */
export function SetStepperFields({
  draft,
  onChange,
  weightError,
  isOnSurface = false,
}: SetStepperFieldsProps) {
  const translate = useTranslations("logging");
  // Side by side from 17 rem of room (a phone card), else stacked. On a
  // desktop column (`bg-surface`) the steppers take the page's color.
  return (
    <div className={cn("@container", isOnSurface && "[&_input]:bg-background")}>
      <div className="grid grid-cols-1 gap-3 @[17rem]:grid-cols-2">
        <FormField label={translate("weightLabel")} error={weightError}>
          <NumberStepper
            {...NUMBER_STEPPER_PRESETS.weight}
            label={translate("weightLabel")}
            value={draft.weightKg}
            onChange={(weightKg) => onChange({ ...draft, weightKg })}
          />
        </FormField>
        <FormField label={translate("repsLabel")}>
          <NumberStepper
            {...NUMBER_STEPPER_PRESETS.reps}
            label={translate("repsLabel")}
            value={draft.reps}
            onChange={(reps) => onChange({ ...draft, reps })}
          />
        </FormField>
      </div>
    </div>
  );
}

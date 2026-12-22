import { Slot } from "radix-ui";
import { useState } from "react";
import { useTranslations } from "use-intl";

import { showToast } from "@/components/ui/toast";
import { createLazyModule } from "@/lib/lazy/create-lazy-module";
import { useModuleOnceOpened } from "@/lib/lazy/use-module-once-opened";

import type { AddExerciseProps } from "./exercise-form.types";

/**
 * "Add exercise" with creating (E06-T03 + E06-T04): the ExercisePicker,
 * whose **Create “{query}”** opens "New exercise" with the query as the
 * name. Saving creates the exercise and hands it to `onSelect` as if it
 * had been picked, so the session adds it; **Use existing** on the
 * duplicate warning hands over that exercise instead. The back arrow
 * returns to the search with the name typed in the form.
 *
 * The picker and the form load once the page rests or with the first press
 * (E10-T03); until then only the trigger is there.
 */
export function AddExercise(props: AddExerciseProps) {
  const translate = useTranslations("ui");
  const [isOpening, setIsOpening] = useState(false);
  const content = useModuleOnceOpened(addExerciseContent, {
    isNeeded: isOpening,
    onFailure: () => {
      setIsOpening(false);
      showToast(translate("loadFailed"));
    },
  });

  if (content !== undefined) {
    return (
      <content.AddExerciseContent {...props} isInitiallyOpen={isOpening} />
    );
  }

  return (
    <Slot.Root
      aria-haspopup="dialog"
      aria-expanded={false}
      aria-busy={isOpening || undefined}
      onClick={() => setIsOpening(true)}
    >
      {props.trigger}
    </Slot.Root>
  );
}

const addExerciseContent = createLazyModule(
  () => import("./add-exercise-content"),
);

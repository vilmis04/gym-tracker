import { useMemo, useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { showToast } from "@/components/ui/toast";

import { ExerciseForm } from "./exercise-form";
import { ExercisePicker } from "./exercise-picker";
import { ExerciseScreen } from "./exercise-screen";

import type { ExerciseMatch, ExerciseSummary } from "../exercises.types";
import type { AddExerciseContentProps } from "./exercise-form.types";

/** What `./add-exercise` loads on demand; use that one. */
export function AddExerciseContent({
  onSelect,
  excludeIds,
  isInSession = false,
  trigger,
  isInitiallyOpen,
}: AddExerciseContentProps) {
  const translate = useTranslations("exercises");
  const [isPickerOpen, setIsPickerOpen] = useState(isInitiallyOpen);
  const [pickerQuery, setPickerQuery] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  // The form's name as typed: it starts as the query and goes back to the
  // search with the back arrow.
  const [draftName, setDraftName] = useState("");
  // A new form (fresh fields) for each "Create".
  const [formCount, setFormCount] = useState(0);
  const excludedIdSet = useMemo(() => new Set(excludeIds), [excludeIds]);
  const triggerWrapperRef = useRef<HTMLSpanElement>(null);
  // Which screen takes focus next: the form after "Create", the search after
  // the back arrow. Focus then stays where that screen put it.
  const isSwitchingScreenRef = useRef(false);

  const changePickerOpen = (shouldOpen: boolean) => {
    setIsPickerOpen(shouldOpen);
    if (!shouldOpen) setPickerQuery("");
  };

  const openForm = (name: string) => {
    isSwitchingScreenRef.current = true;
    setDraftName(name);
    setFormCount((count) => count + 1);
    setIsFormOpen(true);
  };

  const returnToSearch = (name: string) => {
    isSwitchingScreenRef.current = true;
    setIsFormOpen(false);
    setPickerQuery(name.trim());
    setIsPickerOpen(true);
  };

  const addCreatedExercise = (exercise: ExerciseSummary) => {
    setIsFormOpen(false);
    showToast(translate("exerciseCreated", { name: exercise.displayName }));
    onSelect(exercise, { isAlreadyAdded: false });
  };

  const pickExistingExercise = (exercise: ExerciseMatch) => {
    setIsFormOpen(false);
    onSelect(exercise, { isAlreadyAdded: excludedIdSet.has(exercise.id) });
  };

  const keepFocusOnNextScreen = (event: Event) => {
    if (!isSwitchingScreenRef.current) return;
    isSwitchingScreenRef.current = false;
    event.preventDefault();
  };

  // Closing the form returns focus to the picker's trigger, not to the
  // picker's (gone) search field the form opened from.
  const focusTrigger = (event: Event) => {
    if (isSwitchingScreenRef.current) {
      keepFocusOnNextScreen(event);
      return;
    }
    const trigger = triggerWrapperRef.current?.querySelector("button");
    if (!trigger) return;
    event.preventDefault();
    trigger.focus();
  };

  return (
    <>
      <span ref={triggerWrapperRef} className="contents">
        <ExercisePicker
          onSelect={onSelect}
          onCreate={openForm}
          excludeIds={excludeIds}
          trigger={trigger}
          isOpen={isPickerOpen}
          onOpenChange={changePickerOpen}
          initialQuery={pickerQuery}
          onCloseAutoFocus={keepFocusOnNextScreen}
        />
      </span>
      <ExerciseScreen
        isOpen={isFormOpen}
        onOpenChange={setIsFormOpen}
        title={translate("formCreateTitle")}
        onBack={() => returnToSearch(draftName)}
        backLabel={translate("formBackToSearch")}
        onCloseAutoFocus={focusTrigger}
      >
        <ExerciseForm
          key={formCount}
          initialName={draftName}
          submitAction={isInSession ? "create_and_add" : "create"}
          onSaved={addCreatedExercise}
          onUseExisting={pickExistingExercise}
          onNameChange={setDraftName}
        />
      </ExerciseScreen>
    </>
  );
}

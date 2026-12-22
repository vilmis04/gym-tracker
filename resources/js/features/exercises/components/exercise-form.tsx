import { Plus, X } from "lucide-react";
import {
  type FormEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { type ErrorCode, errorMessageKey } from "@/lib/errors";
import { autoTag } from "@/lib/tags/auto-tag";
import {
  addTag,
  applyTagSuggestions,
  removeTag,
} from "@/lib/tags/tag-selection";
import { isKnownTagSlug, type TagSlug } from "@/lib/tags/tag-slug";
import { TagSource } from "@/lib/tags/tag-source";
import type { TagSelection } from "@/lib/tags/tags.types";
import { focusNeighborItem } from "@/lib/utils/focus-neighbor-item";

import { createExercise, updateExercise } from "../exercise-actions";
import { findDuplicateExercise } from "../find-duplicate-exercise";
import { EXERCISE_TAG_COUNT_MAX, exerciseFormSchema } from "../schemas";
import { MachinePicker } from "./machine-picker";
import { TagPicker } from "./tag-picker";
import { useDuplicateExercise } from "./use-duplicate-exercise";
import { useTagOptions } from "./use-tag-options";

import type { ExerciseFormValues, ExerciseView } from "../exercises.types";
import type { MachineSummary } from "../machines.types";
import type {
  ExerciseFormErrors,
  ExerciseFormProps,
} from "./exercise-form.types";

/**
 * The create / edit exercise form (E06-T04), as the mock-ups' "New
 * exercise": **Name** (2–80 characters), **Machine** (MachinePicker, with
 * a × to remove it), **Tags** (suggested from the name and machine by
 * autoTag() as the user types, removable chips and **+ Tag**; suggestions
 * stop once the user adds or removes a tag), and **Add description**
 * (at most 500 characters). While the name exists on that machine (any
 * language, case or accents), a warning offers **Use existing**; the
 * server checks again on save.
 */
export function ExerciseForm({
  exercise,
  initialName = "",
  submitAction,
  onSaved,
  onUseExisting,
  onNameChange,
}: ExerciseFormProps) {
  const translate = useTranslations("exercises");
  const translateError = useTranslations();
  const locale = useLocale();
  const tagOptions = useTagOptions();
  const [name, setName] = useState(exercise?.name ?? initialName);
  const [machine, setMachine] = useState<MachineSummary | null>(() =>
    readMachine(exercise),
  );
  const [tagSelection, setTagSelection] = useState<TagSelection>(() =>
    exercise === undefined
      ? suggestTags({
          selection: EMPTY_TAG_SELECTION,
          name: initialName,
          machine: null,
        })
      : readTagSelection(exercise),
  );
  const [isTagsEditedByHand, setIsTagsEditedByHand] = useState(false);
  const [description, setDescription] = useState(exercise?.description ?? "");
  const [isDescriptionOpen, setIsDescriptionOpen] = useState(
    description !== "",
  );
  const [errors, setErrors] = useState<ExerciseFormErrors>(NO_ERRORS);
  const [saveError, setSaveError] = useState<ErrorCode | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const duplicateRef = useRef<HTMLDivElement>(null);
  const machineRowRef = useRef<HTMLDivElement>(null);
  const tagListRef = useRef<HTMLUListElement>(null);
  const tagsLabelId = useId();

  // The form opens on the name (pre-filled from the search, or the saved
  // one), also when it replaces the details in the same dialog.
  useEffect(() => nameInputRef.current?.focus(), []);

  const machineId = machine?.id ?? null;
  const { duplicate, recordDuplicate } = useDuplicateExercise({
    name,
    machineId,
    exceptId: exercise?.id,
  });

  const tagLabels = useMemo(() => {
    const labels = new Map<string, string>();
    exercise?.tags.forEach(({ slug, label }) => labels.set(slug, label));
    tagOptions?.forEach(({ slug, label }) => labels.set(slug, label));
    return labels;
  }, [exercise, tagOptions]);
  const selectedSlugs = useMemo(
    () => new Set(tagSelection.tags.map(({ slug }) => slug)),
    [tagSelection],
  );
  const hasSuggestedTags =
    !isTagsEditedByHand &&
    tagSelection.tags.some(({ source }) => source === TagSource.AUTO);
  const isDuplicate = duplicate !== null || saveError === "CONFLICT";

  const changeNameOrMachine = (
    nextName: string,
    nextMachine: MachineSummary | null,
  ) => {
    setName(nextName);
    setMachine(nextMachine);
    setSaveError(null);
    if (!isTagsEditedByHand) {
      setTagSelection((selection) =>
        suggestTags({ selection, name: nextName, machine: nextMachine }),
      );
    }
  };

  const changeName = (nextName: string) => {
    changeNameOrMachine(nextName, machine);
    onNameChange?.(nextName);
    setErrors((current) => ({ ...current, name: null }));
  };

  const editTags = (edit: (selection: TagSelection) => TagSelection) => {
    setIsTagsEditedByHand(true);
    setTagSelection(edit);
  };

  const removeMachine = () => {
    // The × goes away with the machine; the picker is the row's first button.
    machineRowRef.current?.querySelector("button")?.focus();
    changeNameOrMachine(name, null);
  };

  const removeTagAt = (index: number, slug: TagSlug) => {
    focusNeighborItem({
      list: tagListRef.current,
      index,
      fallback: nameInputRef.current,
    });
    editTags((selection) => removeTag({ selection, slug }));
  };

  const openDescription = () => {
    setIsDescriptionOpen(true);
    // Focus the field once it renders.
    window.requestAnimationFrame(() => descriptionRef.current?.focus());
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;
    const values = {
      name,
      description,
      machineId,
      tags: tagSelection.tags,
    };
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (nextErrors.name !== null) {
      nameInputRef.current?.focus();
      return;
    }
    if (nextErrors.description) {
      descriptionRef.current?.focus();
      return;
    }
    if (duplicate !== null) {
      duplicateRef.current?.focus();
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    const result =
      exercise === undefined
        ? await createExercise({ values, locale })
        : await updateExercise({ exerciseId: exercise.id, values, locale });
    if (result.ok) {
      setIsSaving(false);
      onSaved(result.data);
      return;
    }
    if (result.error === "CONFLICT") {
      // Find the exercise for "Use existing"; the message shows either way.
      const existing = await findDuplicateExercise({
        name,
        machineId,
        exceptId: exercise?.id,
        locale,
      }).catch(() => null);
      recordDuplicate(existing);
    }
    setIsSaving(false);
    setSaveError(result.error);
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void save(event)}
      className="flex flex-1 flex-col gap-7"
    >
      <FormField
        label={translate("formNameLabel")}
        error={
          errors.name === null
            ? null
            : translate(NAME_ERROR_MESSAGE_KEYS[errors.name])
        }
      >
        <Input
          ref={nameInputRef}
          value={name}
          onChange={(event) => changeName(event.target.value)}
          autoComplete="off"
        />
      </FormField>

      <div ref={machineRowRef} className="flex items-end gap-1">
        <FormField
          label={translate("machinePickerLabel")}
          className="min-w-0 flex-1"
        >
          <MachinePicker
            value={machine}
            onChange={(nextMachine) => changeNameOrMachine(name, nextMachine)}
          />
        </FormField>
        {machine !== null && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={translate("formRemoveMachine", {
              name: machine.displayName,
            })}
            onClick={removeMachine}
            className="mb-1.5 shrink-0"
          >
            <X aria-hidden="true" size={20} strokeWidth={1.5} />
          </Button>
        )}
      </div>

      {isDuplicate && (
        <div
          ref={duplicateRef}
          tabIndex={-1}
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4 outline-none"
        >
          <p className="text-base text-foreground">
            {translate("exerciseDuplicate")}
          </p>
          {duplicate !== null && onUseExisting && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onUseExisting(duplicate)}
            >
              {translate("formUseExisting")}
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <p id={tagsLabelId} className="text-sm text-muted-foreground">
          {translate(
            hasSuggestedTags ? "formTagsSuggestedLabel" : "formTagsLabel",
          )}
        </p>
        <ul
          ref={tagListRef}
          aria-labelledby={tagsLabelId}
          className="flex flex-wrap gap-2"
        >
          {tagSelection.tags.map(({ slug }, index) => (
            <li key={slug} className="max-w-full">
              <Chip
                label={tagLabels.get(slug) ?? slug}
                onRemove={() => removeTagAt(index, slug)}
              />
            </li>
          ))}
          {tagSelection.tags.length < EXERCISE_TAG_COUNT_MAX && (
            <li>
              <TagPicker
                options={tagOptions ?? NO_TAG_OPTIONS}
                selectedSlugs={selectedSlugs}
                onAdd={(slug) =>
                  editTags((selection) => addTag({ selection, slug }))
                }
              />
            </li>
          )}
        </ul>
      </div>

      {isDescriptionOpen ? (
        <FormField
          label={translate("formDescriptionLabel")}
          error={
            errors.description ? translate("exerciseDescriptionLength") : null
          }
        >
          <Textarea
            ref={descriptionRef}
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              setErrors((current) => ({ ...current, description: false }));
            }}
          />
        </FormField>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          onClick={openDescription}
          className="-ml-2 self-start text-muted-foreground"
        >
          <Plus aria-hidden="true" size={16} strokeWidth={1.5} />
          {translate("formAddDescription")}
        </Button>
      )}

      <div className="sticky bottom-0 mt-auto flex flex-col gap-3 bg-popover pt-2">
        {saveError !== null && saveError !== "CONFLICT" && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {translateError(SAVE_ERROR_MESSAGE_KEYS[saveError])}
          </p>
        )}
        <Button type="submit" size="lg" isLoading={isSaving}>
          {translate(SUBMIT_MESSAGE_KEYS[submitAction])}
        </Button>
      </div>
    </form>
  );
}

const EMPTY_TAG_SELECTION: TagSelection = {
  tags: [],
  removedSlugs: new Set(),
};
const NO_TAG_OPTIONS: readonly never[] = [];
const NO_ERRORS: ExerciseFormErrors = { name: null, description: false };

const suggestTags = ({
  selection,
  name,
  machine,
}: {
  selection: TagSelection;
  name: string;
  machine: MachineSummary | null;
}) =>
  applyTagSuggestions({
    selection,
    suggestedSlugs: autoTag({ name, machineName: machine?.displayName }),
  });

// The picker only reads the id and display name.
const readMachine = (exercise: ExerciseView | undefined) => {
  if (exercise?.machineId == null || exercise.machineName === null) {
    return null;
  }
  return {
    id: exercise.machineId,
    name: exercise.machineName,
    displayName: exercise.machineName,
  };
};

const readTagSelection = (exercise: ExerciseView): TagSelection => ({
  tags: exercise.tags.flatMap(({ slug, source }) =>
    isKnownTagSlug(slug) ? [{ slug, source }] : [],
  ),
  removedSlugs: new Set(),
});

const validate = (values: ExerciseFormValues): ExerciseFormErrors => {
  const parsed = exerciseFormSchema.safeParse(values);
  if (parsed.success) return NO_ERRORS;
  const invalidFields = new Set(parsed.error.issues.map(({ path }) => path[0]));
  const nameError = values.name.trim() === "" ? "required" : "length";
  return {
    name: invalidFields.has("name") ? nameError : null,
    description: invalidFields.has("description"),
  };
};

const NAME_ERROR_MESSAGE_KEYS = {
  required: "exerciseNameRequired",
  length: "exerciseNameLength",
} as const;

const SUBMIT_MESSAGE_KEYS = {
  create: "formCreate",
  create_and_add: "formCreateAndAdd",
  save: "save",
} as const;

const SAVE_ERROR_MESSAGE_KEYS = {
  VALIDATION: "exercises.exerciseInvalid",
  FORBIDDEN: "exercises.exerciseEditForbidden",
  NOT_FOUND: "exercises.exerciseSaveFailed",
  UNAUTHORIZED: "exercises.exerciseSaveFailed",
  LOCKED: "exercises.exerciseSaveFailed",
  TOO_MANY_REQUESTS: errorMessageKey.TOO_MANY_REQUESTS,
  UNKNOWN: "exercises.exerciseSaveFailed",
} as const satisfies Record<Exclude<ErrorCode, "CONFLICT">, string>;

import { Plus } from "lucide-react";
import { useCallback, useMemo } from "react";
import { useTranslations } from "use-intl";

import { Combobox } from "@/components/ui/combobox/combobox";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { SpokenComma } from "@/components/ui/spoken-comma";
import { isKnownTagSlug } from "@/lib/tags/tag-slug";
import { cn } from "@/lib/utils/cn";
import { normalizeSearchText } from "@/lib/utils/normalize-search-text";

import type { TagOption } from "../exercises.types";
import type { TagPickerProps } from "./exercise-form.types";

/**
 * The exercise form's **+ Tag** chip (E06-T04): opens the Combobox over
 * every tag not on the exercise yet (popover on desktop, full-height sheet
 * on a phone), filtered as the user types by label in the reader's
 * language or by slug, each with its category. Picking one adds it.
 */
export function TagPicker({ options, selectedSlugs, onAdd }: TagPickerProps) {
  const translate = useTranslations("exercises");
  const availableOptions = useMemo(
    () =>
      options.filter(
        (option) =>
          isKnownTagSlug(option.slug) && !selectedSlugs.has(option.slug),
      ),
    [options, selectedSlugs],
  );

  const search = useCallback(
    (query: string) => {
      const normalizedQuery = normalizeSearchText(query);
      return Promise.resolve(
        availableOptions.filter(
          (option) =>
            normalizeSearchText(option.label).includes(normalizedQuery) ||
            option.slug.includes(normalizedQuery),
        ),
      );
    },
    [availableOptions],
  );

  const addOption = (option: TagOption | null) => {
    if (option === null || !isKnownTagSlug(option.slug)) return;
    onAdd(option.slug);
  };

  return (
    <Combobox
      label={translate("tagPickerLabel")}
      searchPlaceholder={translate("tagPickerSearchPlaceholder")}
      emptyText={translate("tagPickerNoResults")}
      onSearch={search}
      getKey={getTagSlug}
      getLabel={getTagLabel}
      renderItem={(option, { highlightedLabel }) => (
        <div className="flex flex-col gap-0.5">
          <span>
            {highlightedLabel}
            <SpokenComma />
          </span>
          <span className="text-sm text-muted-foreground">
            {translate(TAG_CATEGORY_MESSAGE_KEYS[option.category])}
          </span>
        </div>
      )}
      initialItems={availableOptions}
      // Always empty: the chip adds tags, the form holds them.
      value={null}
      onChange={addOption}
      trigger={
        <button
          type="button"
          className={cn(
            "inline-flex h-10 cursor-pointer items-center gap-1 rounded-full border border-dashed border-border px-3.5 text-sm text-foreground transition-colors duration-150 ease-out hover:bg-surface",
            FOCUS_RING_CLASS_NAME,
          )}
        >
          <Plus aria-hidden="true" size={16} strokeWidth={1.5} />
          {translate("formAddTag")}
        </button>
      }
    />
  );
}

const getTagSlug = (option: TagOption) => option.slug;
const getTagLabel = (option: TagOption) => option.label;

const TAG_CATEGORY_MESSAGE_KEYS = {
  muscle_group: "tagCategoryMuscleGroup",
  movement: "tagCategoryMovement",
  equipment: "tagCategoryEquipment",
} as const satisfies Record<TagOption["category"], string>;

import { Check } from "lucide-react";
import { useId, useMemo, useRef } from "react";
import { useTranslations } from "use-intl";

import { Chip } from "@/components/ui/chip";
import { isKnownTagSlug, type TagSlug } from "@/lib/tags/tag-slug";
import { focusNeighborItem } from "@/lib/utils/focus-neighbor-item";

import { getFilterPillClassName } from "./filter-pill";
import { MachineFilterPicker } from "./machine-filter-picker";
import { TagPicker } from "./tag-picker";

import type { LibraryFilterBarProps } from "../library.types";

/**
 * The library's filters (E06-T07): **+ Tag** and **+ Machine** pills that
 * open a searchable list, and the "Only exercises I've done" toggle pill
 * (`aria-pressed`). What is chosen shows below as removable chips: the tags
 * (an exercise needs every one) and the machine. Each change is a new URL.
 */
export function LibraryFilterBar({
  filters,
  tags,
  machines,
  onChange,
}: LibraryFilterBarProps) {
  const translate = useTranslations("exercises");
  const activeFiltersId = useId();
  const pickersRef = useRef<HTMLDivElement>(null);
  const activeFiltersRef = useRef<HTMLUListElement>(null);
  const tagLabels = useMemo(
    () => new Map(tags.map((tag) => [tag.slug, tag.label])),
    [tags],
  );
  const selectedSlugs = useMemo(
    () => new Set<TagSlug>(filters.tags.filter(isKnownTagSlug)),
    [filters.tags],
  );
  const machine = machines.find(({ id }) => id === filters.machineId);

  const addTag = (slug: TagSlug) =>
    onChange({ ...filters, tags: [...filters.tags, slug] });
  // `index` is the chip's place in the list of active filters.
  const removeFilter = (index: number, changes: Partial<typeof filters>) => {
    focusNeighborItem({
      list: activeFiltersRef.current,
      index,
      fallback: pickersRef.current?.querySelector("button"),
    });
    onChange({ ...filters, ...changes });
  };

  return (
    <div className="flex flex-col gap-3">
      <div ref={pickersRef} className="flex flex-wrap gap-2">
        <TagPicker
          options={tags}
          selectedSlugs={selectedSlugs}
          onAdd={addTag}
        />
        <MachineFilterPicker
          machines={machines}
          selectedId={filters.machineId}
          onSelect={({ id }) => onChange({ ...filters, machineId: id })}
        />
        <button
          type="button"
          aria-pressed={filters.isOnlyDone}
          onClick={() =>
            onChange({ ...filters, isOnlyDone: !filters.isOnlyDone })
          }
          className={getFilterPillClassName({ isOn: filters.isOnlyDone })}
        >
          {filters.isOnlyDone && (
            <Check aria-hidden="true" size={16} strokeWidth={1.5} />
          )}
          {translate("libraryOnlyDone")}
        </button>
      </div>
      {(filters.tags.length > 0 || machine !== undefined) && (
        <>
          <span id={activeFiltersId} hidden>
            {translate("libraryActiveFilters")}
          </span>
          <ul
            ref={activeFiltersRef}
            aria-labelledby={activeFiltersId}
            className="flex flex-wrap gap-2"
          >
            {filters.tags.map((slug, index) => {
              const label = tagLabels.get(slug) ?? slug;
              return (
                <li key={slug} className="max-w-full">
                  <Chip
                    label={label}
                    onRemove={() =>
                      removeFilter(index, {
                        tags: filters.tags.filter((tag) => tag !== slug),
                      })
                    }
                    removeLabel={translate("libraryRemoveTagFilter", {
                      name: label,
                    })}
                  />
                </li>
              );
            })}
            {machine !== undefined && (
              <li className="max-w-full">
                <Chip
                  label={machine.displayName}
                  onRemove={() =>
                    removeFilter(filters.tags.length, { machineId: null })
                  }
                  removeLabel={translate("libraryRemoveMachineFilter", {
                    name: machine.displayName,
                  })}
                />
              </li>
            )}
          </ul>
        </>
      )}
    </div>
  );
}

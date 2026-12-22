import { Check } from "lucide-react";
import { useCallback, useId } from "react";
import { useTranslations } from "use-intl";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { getFilterPillClassName } from "@/features/exercises/components/filter-pill";
import { cn } from "@/lib/utils/cn";

import type { TagFilterProps } from "../progress.types";

/**
 * The overview's tag filter (E09-T06): a toggle per tag, any number of them on.
 * The label says that an exercise needs only one (the library's filter wants
 * every tag). One row that scrolls sideways on phones, where all of them would
 * push the page down; they wrap from 1024 px.
 */
export function TagFilter({
  choices,
  selected,
  onChange,
  ref,
}: TagFilterProps) {
  const translate = useTranslations("progress");
  const labelId = useId();

  const toggleTag = (tag: (typeof selected)[number]) =>
    onChange(
      selected.includes(tag)
        ? selected.filter((slug) => slug !== tag)
        : [...selected, tag],
    );

  // A link's tag may be out of sight.
  const scrollToFirstChosen = useCallback((row: HTMLDivElement | null) => {
    const chosen = row?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (row && chosen) {
      row.scrollLeft =
        chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
    }
  }, []);

  return (
    <div
      ref={ref}
      role="group"
      aria-labelledby={labelId}
      // Takes the focus of buttons that go away with the filter.
      tabIndex={-1}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-md",
        FOCUS_RING_CLASS_NAME,
      )}
    >
      <span id={labelId} className="text-sm text-muted-foreground">
        {translate("tagFilterLabel")}
      </span>
      <div
        ref={scrollToFirstChosen}
        // To the page's edges; the padding leaves room for the focus ring.
        className="relative -mx-4 -my-1 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0"
      >
        {choices.map(({ slug, label }) => {
          const isOn = selected.includes(slug);
          return (
            <button
              key={slug}
              type="button"
              aria-pressed={isOn}
              onClick={() => toggleTag(slug)}
              className={cn(
                getFilterPillClassName({ isOn }),
                "h-11 shrink-0 border-solid whitespace-nowrap",
              )}
            >
              {isOn && <Check aria-hidden="true" size={16} strokeWidth={1.5} />}
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

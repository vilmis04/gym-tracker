import { ChevronDown } from "lucide-react";
import { useTranslations } from "use-intl";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { EXERCISE_SORTS } from "../progress-paths";
import { SORT_MESSAGE_KEYS } from "./progress-messages";
import { getProgressPillClassName } from "./progress-pill";

import type { ExerciseSortMenuProps } from "../progress.types";

/** The order of the overview's exercises: a pill that says it. */
export function ExerciseSortMenu({ sort, onSelect }: ExerciseSortMenuProps) {
  const translate = useTranslations("progress");
  const sortName = translate(SORT_MESSAGE_KEYS[sort]);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`${translate("sortLabel")}: ${sortName}`}
          className={getProgressPillClassName({ isSelected: false })}
        >
          {sortName}
          <ChevronDown
            aria-hidden="true"
            size={16}
            strokeWidth={1.75}
            className="text-muted-foreground"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>{translate("sortLabel")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          aria-label={translate("sortLabel")}
          value={sort}
        >
          {EXERCISE_SORTS.map((option) => (
            <DropdownMenuRadioItem
              key={option}
              value={option}
              onSelect={() => onSelect(option)}
            >
              {translate(SORT_MESSAGE_KEYS[option])}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

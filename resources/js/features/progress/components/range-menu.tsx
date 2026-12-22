import { CalendarRange, ChevronDown } from "lucide-react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils/cn";

import { PROGRESS_RANGES } from "../filter-by-range";
import { RANGE_MESSAGE_KEYS } from "./progress-messages";
import { getProgressPillClassName } from "./progress-pill";

import type { RangeMenuProps } from "../progress.types";

/**
 * The time range (E09-T03): an icon in the header on phones, where the
 * headline says the range, and a pill beside the metrics on desktop.
 */
export function RangeMenu({
  range,
  onSelect,
  variant,
  className,
}: RangeMenuProps) {
  const translate = useTranslations("progress");
  const rangeName = translate(RANGE_MESSAGE_KEYS[range]);
  const label = `${translate("rangeLabel")}: ${rangeName}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "icon" ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={label}
            className={className}
          >
            <CalendarRange aria-hidden="true" size={24} strokeWidth={1.5} />
          </Button>
        ) : (
          <button
            type="button"
            aria-label={label}
            className={cn(
              getProgressPillClassName({ isSelected: false }),
              className,
            )}
          >
            {rangeName}
            <ChevronDown
              aria-hidden="true"
              size={16}
              strokeWidth={1.75}
              className="text-muted-foreground"
            />
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>{translate("rangeLabel")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          aria-label={translate("rangeLabel")}
          value={range}
        >
          {PROGRESS_RANGES.map((option) => (
            <DropdownMenuRadioItem
              key={option}
              value={option}
              onSelect={() => onSelect(option)}
            >
              {translate(RANGE_MESSAGE_KEYS[option])}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

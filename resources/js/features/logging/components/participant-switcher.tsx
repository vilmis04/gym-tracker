import { useTranslations } from "use-intl";

import { Avatar } from "@/components/ui/avatar";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { cn } from "@/lib/utils/cn";

import type { ParticipantSwitcherProps } from "../logging.types";

/**
 * Whose sets the open card shows (E08-T04, the Session mock-up's chips): a
 * 44 px pill per participant with their avatar and name, the chosen one
 * outlined in the foreground color and semibold (`aria-pressed`). Wraps
 * onto more rows when there are many.
 */
export function ParticipantSwitcher({
  participants,
  selectedId,
  onSelect,
}: ParticipantSwitcherProps) {
  const translate = useTranslations("logging");

  return (
    <div
      role="group"
      aria-label={translate("loggingFor")}
      className="flex flex-wrap gap-2"
    >
      {participants.map(({ id, displayName, avatarUrl }) => {
        const isSelected = id === selectedId;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(id)}
            className={cn(
              "flex h-11 items-center gap-2 rounded-full border bg-transparent py-0 pr-3.5 pl-2 text-sm transition-colors",
              isSelected
                ? "border-foreground font-semibold"
                : "border-border font-normal",
              FOCUS_RING_CLASS_NAME,
            )}
          >
            <Avatar
              name={displayName}
              imageUrl={avatarUrl}
              size="sm"
              isDecorative
            />
            {displayName}
          </button>
        );
      })}
    </div>
  );
}

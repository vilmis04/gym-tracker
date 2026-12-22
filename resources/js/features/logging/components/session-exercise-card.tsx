import { ChevronDown } from "lucide-react";
import { useId } from "react";
import { useTranslations } from "use-intl";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { SessionActionsMenu } from "@/features/sessions/components/session-actions-menu";
import { cn } from "@/lib/utils/cn";

import type { SessionExerciseCardProps } from "../logging.types";

/**
 * One exercise of the session page (E08-T02), as the Session mock-up's
 * rows: collapsed, a 56 px row with the name and the machine; open, the
 * name as a 20 px heading over the body (`children`: E08-T04's logging, a
 * placeholder until then). The header is a disclosure button inside an
 * `h2`; beside it the ⋯ menu (`menuItems`: Move up / down, Remove; E08-T04
 * adds the machine, tags and its own actions) and, from 1024 px, the drag
 * handle. A dragged card is dimmed, and a line shows where it would land.
 */
export function SessionExerciseCard({
  entry,
  isExpanded,
  onExpandedChange,
  menuItems,
  menuTriggerRef,
  dragHandle,
  dragProps,
  dropIndicator = null,
  isDragged = false,
  children,
  cardRef,
}: SessionExerciseCardProps) {
  const translate = useTranslations("logging");
  const bodyId = useId();
  const headingId = useId();
  const { exercise } = entry;

  return (
    <li
      ref={cardRef}
      data-drop-indicator={dropIndicator ?? undefined}
      className={cn(
        "relative scroll-mt-4 scroll-mb-[calc(var(--bottom-nav-inset)+6rem)] border-b border-border lg:scroll-mb-24",
        isDragged && "opacity-50",
        "data-[drop-indicator=after]:after:absolute data-[drop-indicator=after]:after:inset-x-0 data-[drop-indicator=after]:after:-bottom-px data-[drop-indicator=after]:after:h-0.5 data-[drop-indicator=after]:after:bg-primary",
        "data-[drop-indicator=before]:before:absolute data-[drop-indicator=before]:before:inset-x-0 data-[drop-indicator=before]:before:-top-px data-[drop-indicator=before]:before:h-0.5 data-[drop-indicator=before]:before:bg-primary",
      )}
      {...dragProps}
    >
      <div className="flex min-h-14 items-center gap-1">
        {dragHandle}
        <h2 id={headingId} className="m-0 min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-controls={bodyId}
            onClick={() => onExpandedChange(!isExpanded)}
            className={cn(
              "flex min-h-14 w-full items-center gap-3 rounded-md text-left",
              FOCUS_RING_CLASS_NAME,
            )}
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span
                className={cn(
                  "truncate",
                  isExpanded
                    ? "text-xl font-semibold"
                    : "text-base font-medium",
                )}
              >
                {exercise.displayName}
              </span>
              {exercise.machineName !== null && (
                <span className="truncate text-sm font-normal text-muted-foreground">
                  {exercise.machineName}
                </span>
              )}
            </span>
            <ChevronDown
              aria-hidden="true"
              size={18}
              strokeWidth={1.75}
              className={cn(
                "shrink-0 text-muted-foreground transition-transform",
                isExpanded && "rotate-180",
              )}
            />
          </button>
        </h2>
        <SessionActionsMenu
          items={menuItems}
          triggerRef={menuTriggerRef}
          label={translate("exerciseActions", { name: exercise.displayName })}
        />
      </div>
      <div
        id={bodyId}
        role="region"
        aria-labelledby={headingId}
        hidden={!isExpanded}
        className="pb-5"
      >
        {isExpanded && children}
      </div>
    </li>
  );
}

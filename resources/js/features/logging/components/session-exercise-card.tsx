import { ChevronDown } from "lucide-react";
import { useId } from "react";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { cn } from "@/lib/utils/cn";

import type { SessionExerciseCardProps } from "../logging.types";

/**
 * One exercise of the session page on phones (E08-T02, E08-T04), as the
 * Session mock-up's rows: collapsed, a 56 px row with the name and, on the
 * right, the signed-in user's own result ("4 × 8 · 82.5 kg", "Not
 * started"); open, the name as a 20 px heading over the logging
 * (`children`). The header is a disclosure button inside an `h2`; beside
 * it the ⋯ menu.
 */
export function SessionExerciseCard({
  entry,
  isExpanded,
  onExpandedChange,
  summary,
  menu,
  children,
  cardRef,
}: SessionExerciseCardProps) {
  const bodyId = useId();
  const headingId = useId();
  const { exercise } = entry;

  return (
    <li
      ref={cardRef}
      className="scroll-mt-4 scroll-mb-[calc(var(--bottom-nav-inset)+6rem)] border-b border-border"
    >
      <div className="flex min-h-14 items-center gap-1">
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
            <span
              className={cn(
                "min-w-0 flex-1 truncate",
                isExpanded ? "text-xl font-semibold" : "text-base font-medium",
              )}
            >
              {exercise.displayName}
            </span>{" "}
            {!isExpanded && (
              <span className="shrink-0 text-sm font-normal text-muted-foreground tabular-nums">
                {summary}
              </span>
            )}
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
        {menu}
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

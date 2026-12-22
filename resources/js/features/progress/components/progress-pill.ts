import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { cn } from "@/lib/utils/cn";

/**
 * A choice of the progress page (metric, time range): an outlined 44 px
 * button that fills its grid cell on phones and is a pill from 1024 px. The
 * selected one has a dark outline and semibold text, as on the mock-up.
 */
export const getProgressPillClassName = ({
  isSelected,
}: {
  isSelected: boolean;
}) =>
  cn(
    "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border bg-transparent px-3 py-1.5 text-sm text-foreground transition-colors duration-150 ease-out hover:bg-surface lg:rounded-full lg:px-4",
    FOCUS_RING_CLASS_NAME,
    isSelected ? "border-foreground font-semibold" : "border-input",
  );

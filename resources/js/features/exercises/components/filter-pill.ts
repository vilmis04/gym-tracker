import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { cn } from "@/lib/utils/cn";

/**
 * A filter button of the library, the exercise form's "+ Tag" chip: a
 * 40 px pill, dashed while it adds, filled while it is on.
 */
export const getFilterPillClassName = ({ isOn }: { isOn: boolean }) =>
  cn(
    "inline-flex h-10 cursor-pointer items-center gap-1 rounded-full border px-3.5 text-sm text-foreground transition-colors duration-150 ease-out",
    FOCUS_RING_CLASS_NAME,
    isOn
      ? "border-transparent bg-primary-soft font-medium"
      : "border-dashed border-border hover:bg-surface",
  );

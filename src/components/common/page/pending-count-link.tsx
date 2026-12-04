import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { cn } from "@/lib/utils/cn";

import type { PendingCountLinkProps } from "./pending-count-link.types";

/**
 * A Home pending row (E05-T03; shared since E07-T03), the Home mock-up's
 * "2 session invitations": a 52 px bordered link with a small `destructive`
 * dot, the count and a chevron, to where the pending items are answered.
 * There are no count badges on the navigation (docs/ui-mockups.md), so this
 * is where pending things show. Callers hide it at 0.
 */
export function PendingCountLink({ href, label }: PendingCountLinkProps) {
  return (
    <Link
      href={href}
      className={cn(
        "flex min-h-13 items-center gap-3 rounded-lg border border-border px-4 text-foreground",
        FOCUS_RING_CLASS_NAME,
      )}
    >
      <span aria-hidden="true" className="size-2 rounded-full bg-destructive" />
      <span className="flex-1">{label}</span>
      <ChevronRight
        aria-hidden="true"
        size={18}
        strokeWidth={1.5}
        className="text-muted-foreground"
      />
    </Link>
  );
}

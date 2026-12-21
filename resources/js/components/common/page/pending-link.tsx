import { Link } from "@inertiajs/react";
import { ChevronRight } from "lucide-react";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { cn } from "@/lib/utils/cn";

import type { PendingLinkProps } from "./pending-link.types";

/**
 * Home's pending row, as the Home mock-up's "2 session invitations" row: a
 * 52 px bordered link with a small `destructive` dot, the count in words and
 * a chevron, to where the pending items are answered. Used for buddy
 * requests (E05-T03) and session invitations (E07-T07).
 */
export function PendingLink({ href, label }: PendingLinkProps) {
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

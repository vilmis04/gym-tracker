/**
 * Whether a session completed at `completedAt` can still be reopened (and
 * its details edited): less than 7 days ago (decision D7). Mirrors the
 * database's `is_within_session_edit_window()`, which has the last word
 * (a reopen after the window fails with `session_locked` → `LOCKED`); the
 * app only uses it to decide what to offer. `false` while not completed.
 */
export function isWithinSessionEditWindow(
  completedAt: string | null,
  now: Date,
): boolean {
  if (completedAt === null) return false;
  return (
    new Date(completedAt).getTime() > now.getTime() - EDIT_WINDOW_MILLISECONDS
  );
}

const EDIT_WINDOW_MILLISECONDS = 7 * 24 * 60 * 60 * 1000;

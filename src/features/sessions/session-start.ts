import type { SessionListItem } from "./sessions.types";

/**
 * When a session starts or started: its real start once it has one, else
 * the planned time (E07-T03: the date and time on its row).
 */
export function getSessionStart({
  startedAt,
  scheduledAt,
}: Pick<SessionListItem, "startedAt" | "scheduledAt">): Date {
  return new Date(startedAt ?? scheduledAt);
}

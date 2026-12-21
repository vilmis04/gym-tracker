import { Copy } from "lucide-react";
import { useTranslations } from "use-intl";

import { showToast } from "@/components/ui/toast";
import type { BuddyUser } from "@/features/buddies/buddies.types";
import type { SessionMenuItem } from "@/features/sessions/sessions.types";

import type { CopyLastAttemptOptions, SessionLogEntry } from "../logging.types";

/**
 * **Copy all** for an exercise's ⋯ menu (E08-T05): an item per participant
 * (phones: the chosen one; desktop: every column) who has a last attempt and
 * no sets of the exercise yet, which logs that attempt's sets as new sets,
 * in order and in one request (editable like any other). Once someone has
 * started the exercise it is gone, so copying can't double their sets.
 */
export function useCopyLastAttemptItems({
  participants,
  getSets,
  getLastAttempt,
  setLog,
}: CopyLastAttemptOptions) {
  const translate = useTranslations("logging");

  return (
    entry: SessionLogEntry,
    targets: readonly BuddyUser[],
  ): SessionMenuItem[] =>
    targets.flatMap((participant) => {
      const lastAttempt = getLastAttempt(entry.exercise.id, participant.id);
      if (lastAttempt.status !== "ready" || lastAttempt.lastAttempt === null) {
        return [];
      }
      const { sets } = lastAttempt.lastAttempt;
      if (sets.length === 0 || getSets(entry.id, participant.id).length > 0) {
        return [];
      }
      return [
        {
          key: `copyLastAttempt:${participant.id}`,
          label:
            participants.length > 1
              ? translate("copyLastAttemptFor", {
                  name: participant.displayName,
                })
              : translate("copyLastAttempt"),
          icon: Copy,
          onSelect: () => {
            setLog.logSets(
              entry.id,
              participant.id,
              sets.map(({ weightKg, reps }) => ({ weightKg, reps })),
            );
            showToast(translate("setsCopied", { count: sets.length }));
          },
        },
      ];
    });
}

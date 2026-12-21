import { NotebookPen } from "lucide-react";
import { useTranslations } from "use-intl";

import type { BuddyUser } from "@/features/buddies/buddies.types";
import type { SessionMenuItem } from "@/features/sessions/sessions.types";

import type { NoteItemsOptions, SessionLogEntry } from "../logging.types";

/**
 * **Add note** / **Edit note** for an exercise's ⋯ menu (E08-T06): an item
 * per participant (phones: the chosen one; desktop: every column) that
 * opens their note field, opening the card first.
 */
export function useNoteItems({
  participants,
  noteLog,
  onOpen,
}: NoteItemsOptions) {
  const translate = useTranslations("logging");

  return (
    entry: SessionLogEntry,
    targets: readonly BuddyUser[],
  ): SessionMenuItem[] =>
    targets.map((participant) => {
      const hasNote = noteLog.getNote(entry.id, participant.id) !== null;
      const label =
        participants.length > 1
          ? translate(hasNote ? "editNoteFor" : "addNoteFor", {
              name: participant.displayName,
            })
          : translate(hasNote ? "editNote" : "addNote");
      return {
        key: `note:${participant.id}`,
        label,
        icon: NotebookPen,
        shouldSkipFocusReturn: true,
        onSelect: () => {
          onOpen(entry);
          noteLog.openNoteEditor(entry.id, participant.id);
        },
      };
    });
}

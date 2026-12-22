import { useEffect, useRef } from "react";
import { useTranslations } from "use-intl";

import { Avatar } from "@/components/ui/avatar";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { useDeletedUser } from "@/lib/profiles/use-deleted-user";
import { cn } from "@/lib/utils/cn";

import { NoteEditor } from "./note-editor";

import type { ParticipantNoteProps } from "../logging.types";

/**
 * A participant's note under their sets (E08-T06): one muted 14 px line
 * with the italic label "Note", which editors tap to edit (read-only
 * sessions show the whole note), and the small avatar of whoever saved it
 * when that wasn't the participant ("Deleted user" once their account is
 * gone, E10-T05). The field opens from the line or the
 * ⋯ menu's **Add note**; without a note and closed there is nothing.
 */
export function ParticipantNote({
  entryId,
  participant,
  canEdit,
  noteLog,
  layout,
  onClosedWithoutNote,
}: ParticipantNoteProps) {
  const translate = useTranslations("logging");
  const deletedUser = useDeletedUser();
  const note = noteLog.getNote(entryId, participant.id);
  const { editingNote } = noteLog;
  const isEditing =
    canEdit &&
    editingNote?.entryId === entryId &&
    editingNote.participantId === participant.id;
  const noteButtonRef = useRef<HTMLButtonElement>(null);
  const shouldReturnFocusRef = useRef(false);

  // The closed field had the focus: it goes to the note it left, if any.
  useEffect(() => {
    if (isEditing || !shouldReturnFocusRef.current) return;
    shouldReturnFocusRef.current = false;
    if (noteButtonRef.current === null) onClosedWithoutNote();
    else noteButtonRef.current.focus();
  }, [isEditing, onClosedWithoutNote]);

  if (isEditing) {
    return (
      <NoteEditor
        participantName={participant.displayName}
        initialNote={note?.note ?? ""}
        status={noteLog.getNoteStatus(entryId, participant.id)}
        onSave={(text, isPageHiding) =>
          noteLog.saveNote(entryId, participant.id, text, isPageHiding)
        }
        onRetry={() => noteLog.retryNote(entryId, participant.id)}
        onClose={() => {
          shouldReturnFocusRef.current = true;
          noteLog.closeNoteEditor();
        }}
        isOnSurface={layout === "column"}
      />
    );
  }
  if (note === null) return null;
  const editor =
    note.updatedBy?.id === participant.id
      ? null
      : (note.updatedBy ?? deletedUser);
  const content = (
    <>
      <span className={cn("min-w-0 flex-1", canEdit && "truncate")}>
        <span className="italic">{translate("noteLabel")}</span> {note.note}
      </span>
      {editor !== null && (
        <>
          <Avatar
            name={editor.displayName}
            imageUrl={editor.avatarUrl}
            size="sm"
            isDecorative
            className="shrink-0"
          />
          <span className="sr-only">
            {translate("noteEditedBy", { name: editor.displayName })}
          </span>
        </>
      )}
    </>
  );

  if (!canEdit) {
    return (
      <p className="m-0 flex items-start gap-2 text-sm break-words whitespace-pre-line text-muted-foreground">
        {content}
      </p>
    );
  }
  return (
    <button
      ref={noteButtonRef}
      type="button"
      onClick={() => noteLog.openNoteEditor(entryId, participant.id)}
      aria-label={[
        translate("editNoteOf", {
          name: participant.displayName,
          note: note.note,
        }),
        editor === null
          ? null
          : translate("noteEditedBy", { name: editor.displayName }),
      ]
        .filter((part) => part !== null)
        .join(" ")}
      className={cn(
        "-my-2 flex min-h-11 w-full items-center gap-2 rounded-sm text-left text-sm text-muted-foreground",
        FOCUS_RING_CLASS_NAME,
      )}
    >
      {content}
    </button>
  );
}

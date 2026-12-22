import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils/cn";

import { MAX_NOTE_LENGTH } from "../schemas";

import type { NoteEditorProps } from "../logging.types";

/**
 * A participant's note field (E08-T06): saves 800 ms after typing stops,
 * when it loses focus, when it closes (**Done**, Esc, the card or
 * participant changing, another page) and when the page is hidden or left
 * (`pagehide`, `visibilitychange`), so a note typed before leaving is never
 * lost. "Saving…" / "Saved" under it once something was sent. At most 1000
 * characters (more isn't taken, also when pasted); the counter shows from
 * 800 and turns terracotta at the limit. What is typed stays as typed: a
 * reload of the page doesn't replace it.
 */
export function NoteEditor({
  participantName,
  initialNote,
  status,
  onSave,
  onRetry,
  onClose,
  isOnSurface,
}: NoteEditorProps) {
  const translate = useTranslations("logging");
  const fieldId = useId();
  const statusId = useId();
  const counterId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(initialNote);
  const [hasSent, setHasSent] = useState(false);
  const textRef = useRef(initialNote);
  const lastSavedRef = useRef(initialNote.trim());
  const timerRef = useRef<number | undefined>(undefined);
  // The latest onSave for the listeners and the unmount, which outlive renders.
  const onSaveRef = useRef(onSave);
  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  const flush = useCallback((isPageHiding = false) => {
    window.clearTimeout(timerRef.current);
    timerRef.current = undefined;
    const trimmed = textRef.current.trim();
    if (trimmed === lastSavedRef.current) return;
    lastSavedRef.current = trimmed;
    setHasSent(true);
    onSaveRef.current(trimmed, isPageHiding);
  }, []);

  useEffect(() => {
    // After the card that opened it has scrolled.
    const frame = window.requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (textarea === null) return;
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      textarea.scrollIntoView?.({ block: "nearest" });
    });
    const saveWhenHidden = () => {
      if (document.visibilityState === "hidden") flush(true);
    };
    const saveOnPageHide = () => flush(true);
    document.addEventListener("visibilitychange", saveWhenHidden);
    window.addEventListener("pagehide", saveOnPageHide);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", saveWhenHidden);
      window.removeEventListener("pagehide", saveOnPageHide);
      // Closed, another card or participant, or another page.
      flush();
    };
  }, [flush]);

  const changeText = (value: string) => {
    const limited = value.slice(0, MAX_NOTE_LENGTH);
    textRef.current = limited;
    setText(limited);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => flush(), SAVE_DELAY_MS);
  };
  const close = () => {
    flush();
    onClose();
  };
  const retry = () => {
    // Retry goes away while it saves.
    textareaRef.current?.focus();
    onRetry();
  };
  const isCounterShown = text.length >= COUNTER_FROM_LENGTH;
  const isAtLimit = text.length >= MAX_NOTE_LENGTH;

  const renderStatus = () => {
    if (!hasSent) return null;
    if (status === "failed") {
      return (
        <>
          <span className="font-medium text-destructive">
            {translate("noteNotSaved")}
          </span>
          <Button variant="ghost" size="sm" onClick={retry}>
            {translate("retry")}
          </Button>
        </>
      );
    }
    // No status any more: a reload holds the saved note.
    return translate(status === "saving" ? "noteSaving" : "noteSaved");
  };

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={fieldId}>
        {translate("noteFor", { name: participantName })}
      </Label>
      <Textarea
        ref={textareaRef}
        id={fieldId}
        rows={3}
        className={cn(isOnSurface && "bg-background")}
        value={text}
        maxLength={MAX_NOTE_LENGTH}
        aria-describedby={
          isCounterShown ? `${statusId} ${counterId}` : statusId
        }
        onChange={(event) => changeText(event.target.value)}
        onBlur={() => flush()}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          close();
        }}
      />
      <div className="flex min-h-11 items-center gap-3 text-sm text-muted-foreground">
        <p
          id={statusId}
          role="status"
          className="m-0 flex min-w-0 flex-1 items-center gap-1"
        >
          {renderStatus()}
        </p>
        {isCounterShown && (
          <p
            id={counterId}
            className={cn(
              "m-0 tabular-nums",
              isAtLimit ? "font-medium text-destructive" : "text-foreground",
            )}
          >
            {translate("noteCounter", {
              count: text.length,
              max: MAX_NOTE_LENGTH,
            })}
          </p>
        )}
        <Button variant="ghost" size="sm" onClick={close}>
          {translate("noteDone")}
        </Button>
      </div>
    </div>
  );
}

const SAVE_DELAY_MS = 800;
const COUNTER_FROM_LENGTH = 800;

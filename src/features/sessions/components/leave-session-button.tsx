"use client";

import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { showToast } from "@/components/ui/toast";
import { runAction } from "@/lib/actions/run-action";

import { leaveSession } from "../actions";
import { getParticipationFailureMessageKey } from "./session-action-results";

import type { LeaveSessionButtonProps } from "../sessions.types";

/**
 * **Leave session** for a participant who joined (not the owner, who
 * cancels instead; E07-T04). It asks first in an `alertdialog` ("You won’t
 * see {title} anymore… Sets you’ve already logged stay in your history."),
 * like Remove buddy: **Cancel** / **Leave** (destructive). The button spins
 * until the page has re-rendered (the action's `refresh()`), which sends
 * the user to the Sessions page; a toast confirms.
 */
export function LeaveSessionButton({
  sessionId,
  title,
}: LeaveSessionButtonProps) {
  const translate = useTranslations();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const leave = () => {
    setIsDialogOpen(false);
    startTransition(async () => {
      const result = await runAction(() => leaveSession({ sessionId }));
      if (!result.ok) {
        showToast(
          translate(
            getParticipationFailureMessageKey(
              result.error,
              "sessions.sessionChanged",
            ),
          ),
        );
        return;
      }
      showToast(translate("sessions.sessionLeft", { title }));
    });
  };

  return (
    <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
      <DialogTrigger asChild>
        <Button
          variant="secondary"
          isLoading={isPending}
          loadingLabel={translate("sessions.leavingSession")}
          className="self-start"
        >
          {!isPending && (
            <LogOut aria-hidden="true" size={20} strokeWidth={1.5} />
          )}
          {translate("sessions.leaveSession")}
        </Button>
      </DialogTrigger>
      <DialogContent role="alertdialog">
        <DialogHeader>
          <DialogTitle>{translate("sessions.leaveSessionTitle")}</DialogTitle>
          <DialogDescription>
            {translate("sessions.leaveSessionDescription", { title })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{translate("sessions.cancel")}</Button>
          </DialogClose>
          <Button variant="destructive" onClick={leave}>
            {translate("sessions.leave")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

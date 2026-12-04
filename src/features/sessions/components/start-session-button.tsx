"use client";

import { Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { runAction } from "@/lib/actions/run-action";

import { startSession } from "../actions";
import { getSessionActionFailureMessageKey } from "./session-action-results";

import type { StartSessionButtonProps } from "../sessions.types";

/**
 * **Start session** on a planned session's page (E07-T05, any member): the
 * page's primary action — full width under the header on phones, in the
 * header on desktop. It spins until the page has re-rendered as active (the
 * action's `refresh()`); a toast confirms. Someone else starting or
 * cancelling it first: "This session has changed…".
 */
export function StartSessionButton({
  sessionId,
  title,
  size = "md",
  className,
}: StartSessionButtonProps) {
  const translate = useTranslations();
  const [isPending, startTransition] = useTransition();

  const start = () => {
    startTransition(async () => {
      const result = await runAction(() => startSession({ sessionId }));
      showToast(
        result.ok
          ? translate("sessions.sessionStarted", { title })
          : translate(getSessionActionFailureMessageKey(result.error)),
      );
    });
  };

  return (
    <Button
      size={size}
      isLoading={isPending}
      loadingLabel={translate("sessions.startingSession")}
      onClick={start}
      className={className}
    >
      {!isPending && <Play aria-hidden="true" size={20} strokeWidth={1.5} />}
      {translate("sessions.startSession")}
    </Button>
  );
}

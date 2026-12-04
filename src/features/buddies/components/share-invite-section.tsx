"use client";

import { Copy, Share2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useMemo, useSyncExternalStore, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { errorMessageKey } from "@/lib/errors";

import { runBuddyAction } from "./buddy-action-results";
import { InviteQrCode } from "./invite-qr-code";
import { RegenerateInviteDialog } from "./regenerate-invite-dialog";
import { regenerateInviteCode } from "../actions";
import { getBuddyInviteUrl } from "../invite-link";

import type { ShareInviteSectionProps } from "../buddies.types";

/**
 * "Share my invite" in the Add-buddy sheet (E05-T05, docs/open-questions.md
 * Q14): the user's invite link as a QR code to show in the gym, the link
 * itself, **Share** (the system share sheet, where the browser has the Web
 * Share API: phones, some desktops) and **Copy link** (always; on browsers
 * without Web Share it is the only way to share). **Regenerate link**
 * (after a confirmation) replaces the code, so links shared before stop
 * working; the sheet shows the new one after the action's `refresh()`.
 */
export function ShareInviteSection({ inviteCode }: ShareInviteSectionProps) {
  const translate = useTranslations();
  const locale = useLocale();
  const headingId = useId();
  const canShare = useCanShare();
  const [isRegenerating, startRegenerating] = useTransition();
  const inviteUrl = useMemo(
    () => getBuddyInviteUrl({ locale, inviteCode }),
    [locale, inviteCode],
  );

  const copyLink = async () => {
    try {
      // Missing outside secure contexts (e.g. http on a LAN address).
      await navigator.clipboard.writeText(inviteUrl);
      showToast(translate("buddies.inviteLinkCopied"));
    } catch {
      showToast(translate("buddies.inviteLinkCopyFailed"));
    }
  };

  const shareLink = async () => {
    try {
      await navigator.share({
        text: translate("buddies.inviteShareText"),
        url: inviteUrl,
      });
    } catch (error) {
      // The user closed the share sheet: nothing to do.
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copyLink();
    }
  };

  const regenerateLink = () => {
    startRegenerating(async () => {
      const result = await runBuddyAction(() => regenerateInviteCode());
      showToast(
        translate(
          result.ok
            ? "buddies.inviteLinkRegenerated"
            : errorMessageKey[result.error],
        ),
      );
    });
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3
          id={headingId}
          className="text-sm font-medium text-muted-foreground"
        >
          {translate("buddies.shareInviteTitle")}
        </h3>
        <p className="text-sm text-muted-foreground">
          {translate("buddies.shareInviteDescription")}
        </p>
      </div>
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-border p-5">
        <InviteQrCode
          value={inviteUrl}
          label={translate("buddies.inviteQrCode")}
        />
        <p className="text-center text-sm break-all select-all">
          <span className="sr-only">{translate("buddies.inviteLink")}: </span>
          {inviteUrl}
        </p>
        <div className="grid w-full gap-2 sm:auto-cols-fr sm:grid-flow-col">
          {canShare && (
            <Button variant="secondary" size="sm" onClick={shareLink}>
              <Share2 aria-hidden="true" size={18} strokeWidth={1.5} />
              {translate("buddies.shareInvite")}
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={copyLink}>
            <Copy aria-hidden="true" size={18} strokeWidth={1.5} />
            {translate("buddies.copyInviteLink")}
          </Button>
        </div>
      </div>
      <RegenerateInviteDialog
        isRegenerating={isRegenerating}
        onConfirm={regenerateLink}
      />
    </section>
  );
}

/**
 * Whether the browser has the Web Share API. `false` on the server and in
 * the first client render, so both render the same markup.
 */
const useCanShare = () =>
  useSyncExternalStore(
    subscribeToNothing,
    () => typeof navigator.share === "function",
    () => false,
  );

// Web Share support doesn't change while the page is open.
const subscribeToNothing = () => () => {};

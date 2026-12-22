import { Share, SquarePlus, X } from "lucide-react";
import { useId, useState } from "react";
import { useTranslations } from "use-intl";

import { MAIN_CONTENT_ID } from "@/components/common/page/main-content-id";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";
import { forgetInstallPrompt } from "@/lib/web-app/install-prompt";

import { useInstallHint } from "./use-install-hint";

/**
 * "Open it like an app" (E10-T06): **Install** opens Android's dialog; iOS
 * has none, so there it says where the button is. Shown once, whether it is
 * closed, used or left standing.
 */
export function InstallHintCard() {
  const translate = useTranslations("home");
  const translateUi = useTranslations("ui");
  const headingId = useId();
  const [isInstalling, setIsInstalling] = useState(false);
  const { cardRef, installPrompt, isShown, method, close } = useInstallHint();

  if (method === null) return null;

  const closeAndMoveFocus = () => {
    close();
    // The focused button goes away with the card.
    document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
  };

  const install = async () => {
    if (installPrompt === null) return;
    setIsInstalling(true);
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch {
      // The browser took its offer back; its menu still has it.
    }
    forgetInstallPrompt();
    closeAndMoveFocus();
  };

  return (
    <section
      ref={cardRef}
      aria-labelledby={headingId}
      className={cn("max-w-2xl", !isShown && "invisible")}
    >
      <Card className="relative">
        <div className="flex flex-col gap-1.5 pr-9">
          <CardTitle as="h2" id={headingId}>
            {translate("installTitle")}
          </CardTitle>
          <CardDescription>{translate("installDescription")}</CardDescription>
        </div>
        {method === "install_prompt" ? (
          <Button
            variant="secondary"
            isLoading={isInstalling}
            onClick={() => void install()}
            className="self-start"
          >
            {translate("installAction")}
          </Button>
        ) : (
          <ol className="flex flex-col gap-3 text-base">
            <li className="flex items-center gap-3">
              <Share {...STEP_ICON_PROPS} />
              {translate("installShareStep")}
            </li>
            <li className="flex items-center gap-3">
              <SquarePlus {...STEP_ICON_PROPS} />
              {translate("installAddStep")}
            </li>
          </ol>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label={translateUi("close")}
          onClick={closeAndMoveFocus}
          className="absolute top-2 right-2"
        >
          <X aria-hidden="true" size={20} strokeWidth={1.5} />
        </Button>
      </Card>
    </section>
  );
}

const STEP_ICON_PROPS = {
  "aria-hidden": true,
  size: 24,
  strokeWidth: 1.5,
  className: "shrink-0 text-primary",
} as const;

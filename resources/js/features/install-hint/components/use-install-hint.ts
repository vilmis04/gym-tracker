import { useEffect, useRef, useState } from "react";

import { useInstallPrompt } from "@/lib/web-app/install-prompt";

import { claimInstallHint } from "../claim-install-hint";
import { findInstallMethod } from "../find-install-method";

import type { InstallHintState, InstallMethod } from "../install-hint.types";

/**
 * When the hint shows. On a device that can install the app its card first
 * takes its place unseen; once most of that is on the screen the server is
 * asked whether this is the one time. So the hint isn't used up below the
 * fold, and nothing on the page moves when it appears.
 */
export function useInstallHint() {
  const cardRef = useRef<HTMLElement>(null);
  const [state, setState] = useState<InstallHintState>("measuring");
  const installPrompt = useInstallPrompt();
  const availableMethod = findInstallMethod({
    hasInstallPrompt: installPrompt !== null,
  });
  // What it was shown with: the browser's prompt goes away once used.
  const [shownMethod, setShownMethod] = useState<InstallMethod | null>(null);
  const method = shownMethod ?? availableMethod;

  useEffect(() => {
    const card = cardRef.current;
    if (card === null || state !== "measuring" || method === null) return;

    let isCancelled = false;
    const claim = async () => {
      const isClaimed = await claimInstallHint();
      if (isCancelled) return;
      setShownMethod(method);
      setState(isClaimed ? "shown" : "closed");
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        observer.disconnect();
        void claim();
      },
      { threshold: 0.75, rootMargin: `0px 0px -${BOTTOM_NAV_HEIGHT_PX}px` },
    );
    observer.observe(card);
    return () => {
      isCancelled = true;
      observer.disconnect();
    };
  }, [state, method]);

  return {
    cardRef,
    installPrompt,
    isShown: state === "shown",
    method: state === "closed" ? null : method,
    close: () => setState("closed"),
  };
}

// --bottom-nav-height in app.css: a card behind the navigation isn't seen.
const BOTTOM_NAV_HEIGHT_PX = 76;

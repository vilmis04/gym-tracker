import { getAppPath } from "@/components/common/app-shell/nav-items";
import {
  getNewSessionPath,
  getSessionPath,
} from "@/features/sessions/session-paths";
import type { Locale } from "@/lib/i18n/i18n.types";

import type {
  OnboardingProgress,
  OnboardingStep,
  OnboardingStepKey,
} from "./home.types";

export const ONBOARDING_STEP_KEYS = [
  "addBuddy",
  "startSession",
  "logSet",
] as const;

/**
 * Home's new-user steps (E07-T07): "Add a gym buddy" (done with a buddy;
 * the Buddies page), "Start your first session" (done while one is running;
 * the New session form) and "Log your first set" (the running session's
 * page, else the New session form: sets are logged in a session). The first
 * step not done is `next`.
 *
 * A user is new until they have completed a session; `null` from then on
 * (Home shows no steps). Logging sets comes with E08, so until then "Log
 * your first set" is never done and completing a session ends the
 * onboarding; E08 can switch both to "has logged a set".
 */
export function getOnboardingSteps(
  locale: Locale,
  { buddyCount, completedSessionCount, activeSessionId }: OnboardingProgress,
): OnboardingStep[] | null {
  if (completedSessionCount > 0) return null;

  const newSessionPath = getNewSessionPath(locale);
  const targets = {
    addBuddy: {
      isDone: buddyCount > 0,
      href: getAppPath(locale, "buddies"),
    },
    startSession: { isDone: activeSessionId !== null, href: newSessionPath },
    logSet: {
      isDone: false,
      href:
        activeSessionId === null
          ? newSessionPath
          : getSessionPath(locale, activeSessionId),
    },
  } as const satisfies Record<
    OnboardingStepKey,
    { isDone: boolean; href: string }
  >;
  const nextKey = ONBOARDING_STEP_KEYS.find((key) => !targets[key].isDone);

  return ONBOARDING_STEP_KEYS.map((key) => {
    const { isDone, href } = targets[key];
    if (isDone) return { key, state: "done", href };
    return { key, state: key === nextKey ? "next" : "upcoming", href };
  });
}

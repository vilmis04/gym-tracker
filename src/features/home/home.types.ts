import type { ONBOARDING_STEP_KEYS } from "./onboarding-steps";

/** Home's onboarding steps (E07-T07), in order: `addBuddy | startSession | logSet`. */
export type OnboardingStepKey = (typeof ONBOARDING_STEP_KEYS)[number];

/**
 * `done`: already reached (a check); `next`: the first step not done yet
 * (highlighted, `aria-current="step"`); `upcoming`: after the next one.
 */
export type OnboardingStepState = "done" | "next" | "upcoming";

/** One onboarding step: what it is, how far the user is, where it leads. */
export interface OnboardingStep {
  key: OnboardingStepKey;
  state: OnboardingStepState;
  /** The screen that does the step (always a link, done or not). */
  href: string;
}

/** What decides whether Home shows the onboarding and each step's state. */
export interface OnboardingProgress {
  /** Accepted buddies (`countBuddies()`). */
  buddyCount: number;
  /** Completed sessions the user took part in (`countCompletedSessions()`). */
  completedSessionCount: number;
  /** The session running now (the Continue card's); `null` for none. */
  activeSessionId: string | null;
}

export interface OnboardingStepListProps {
  steps: readonly OnboardingStep[];
}

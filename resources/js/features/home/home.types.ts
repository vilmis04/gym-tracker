/** The new-user steps' progress (actions.OnboardingProgress, E07-T07). */
export interface OnboardingProgress {
  hasBuddy: boolean;
  hasStartedSession: boolean;
  hasLoggedSet: boolean;
}

export interface OnboardingStepsProps {
  progress: OnboardingProgress;
  /** The active session the session steps open, else the new session form. */
  activeSessionId: string | null;
}

export type OnboardingStepKey = "addBuddy" | "startSession" | "logSet";

export interface OnboardingStep {
  key: OnboardingStepKey;
  href: string;
  isDone: boolean;
}

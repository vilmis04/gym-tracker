/** Whether saving a preference to the account worked. */
export type PreferenceSaveOutcome = "saved" | "failed";

export type PreferenceSaveOutcomeListener = (
  outcome: PreferenceSaveOutcome,
) => void;

/** The read-only account details the settings page shows (from Google). */
export interface AccountCardProps {
  name: string;
  email: string;
  /** The Google photo; `null` shows the initials. */
  avatarUrl: string | null;
}

export type AccountFailureKey =
  "settings.exportFailed" | "settings.deleteAccountFailed";

/**
 * How this browser adds the app to the home screen: through its own install
 * dialog (Android), or only from its share menu (iOS).
 */
export type InstallMethod = "install_prompt" | "share_menu";

export interface InstallHintProps {
  /** The user has completed two sessions and hasn't seen the hint yet. */
  isDue: boolean;
}

export interface InstallMethodOptions {
  hasInstallPrompt: boolean;
}

/** `measuring` keeps the hint's place, unseen, until it is on the screen. */
export type InstallHintState = "measuring" | "shown" | "closed";

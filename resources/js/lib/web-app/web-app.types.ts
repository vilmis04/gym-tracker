/** Chromium's offer to install the app; TypeScript's DOM types don't have it. */
export interface BeforeInstallPromptEvent extends Event {
  /** Opens the browser's install dialog; works once per event. */
  prompt: () => Promise<unknown>;
  /** Settles when the user has answered the dialog. */
  readonly userChoice: Promise<unknown>;
}

declare global {
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }
}

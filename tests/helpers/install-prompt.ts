import type { BeforeInstallPromptEvent } from "@/lib/web-app/web-app.types";

/**
 * Chromium's offer to install the app, which `answer` settles as the user
 * would by answering its dialog.
 */
export function createInstallPromptEvent() {
  const { promise, resolve } = Promise.withResolvers<void>();
  const event = Object.assign(
    new Event("beforeinstallprompt", { cancelable: true }),
    { prompt: () => Promise.resolve(), userChoice: promise },
  ) satisfies BeforeInstallPromptEvent;
  return { event, answer: resolve };
}

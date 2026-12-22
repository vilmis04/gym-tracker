import { createLazyModule } from "@/lib/lazy/create-lazy-module";
import { useLazyModule } from "@/lib/lazy/use-lazy-module";

import type { ShowToastOptions, Toast } from "./toast.types";

/**
 * Shows a short, calm confirmation (E02-T03): "Set saved", "New personal
 * record: 32.5 kg". Announced politely by screen readers; dismissed after
 * 4 s, by swiping, or from the keyboard (Alt+T focuses the toasts). One
 * shown before the `Toaster` is ready waits for it.
 */
export function showToast(message: string, options: ShowToastOptions = {}) {
  waitingToasts.push({ message, options });
  if (isToasterReady) {
    renderWaitingToasts();
    return;
  }
  // The Toaster renders it once loaded; without a connection the next
  // toast tries again.
  void toastRenderer.load().catch(() => {});
}

/**
 * The toasts, mounted once in the root layout. sonner, which draws them,
 * loads once the page rests or with the first toast (E10-T03).
 */
export function Toaster() {
  const renderer = useLazyModule(toastRenderer, { isNeeded: false });
  return renderer === undefined ? null : (
    <renderer.ToastRenderer onMounted={startRendering} />
  );
}

const toastRenderer = createLazyModule(() => import("./toast-renderer"));
const waitingToasts: Toast[] = [];
let isToasterReady = false;

const renderWaitingToasts = () => {
  const renderer = toastRenderer.get();
  if (renderer === undefined) return;
  for (const toast of waitingToasts.splice(0)) renderer.renderToast(toast);
};

const startRendering = () => {
  isToasterReady = true;
  renderWaitingToasts();
  return () => {
    isToasterReady = false;
  };
};

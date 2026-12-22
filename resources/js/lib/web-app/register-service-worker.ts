import { runWhenIdle } from "@/lib/lazy/run-when-idle";

/**
 * Starts the worker that keeps the app's own files on the device
 * (public/service-worker.js, E10-T06) once the page rests. `buildVersion` is
 * Inertia's asset version, the hash of Vite's manifest: with each deploy the
 * worker has another address, which makes the browser replace it.
 */
export function registerServiceWorker(buildVersion: string | null): () => void {
  // Vite's development server has no built files to keep.
  if (
    !import.meta.env.PROD ||
    buildVersion === null ||
    !("serviceWorker" in navigator)
  ) {
    return () => {};
  }
  const url = `/service-worker.js?version=${encodeURIComponent(buildVersion)}`;
  return runWhenIdle(() => {
    // The app works without it, e.g. offline or with site data turned off.
    void navigator.serviceWorker.register(url).catch(() => {});
  });
}

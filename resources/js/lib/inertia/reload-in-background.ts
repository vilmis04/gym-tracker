import { router } from "@inertiajs/react";

/**
 * Reloads the page's props without the user asking (a live update, a saved
 * change, the tab coming back). A phone that loses its signal meanwhile is
 * expected and the next reload catches up, so a network error is dropped
 * here; `router.reload()` would leave it uncaught and report it to Sentry.
 */
export function reloadInBackground(
  options: Parameters<typeof router.reload>[0] = {},
) {
  router.reload({ ...options, onNetworkError: () => false });
}

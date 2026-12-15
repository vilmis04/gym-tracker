import { router } from "@inertiajs/react";

import { SIGN_OUT_PATH } from "./auth-routes";

/**
 * Ends the session; the server then opens the landing page in the current
 * language and clears the signed-in pages from the browser's history.
 */
export function signOut(): void {
  router.post(SIGN_OUT_PATH);
}

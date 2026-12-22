import { router } from "@inertiajs/react";

/**
 * Reloads the session page's `loggedExercises` (sets and notes) after a
 * save; `onLoaded` runs once the reloaded props hold everything saved
 * before it.
 */
export function reloadLoggedExercises(onLoaded: () => void) {
  router.reload({ only: ["loggedExercises"], onSuccess: onLoaded });
}

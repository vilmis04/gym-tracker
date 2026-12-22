import { reloadInBackground } from "@/lib/inertia/reload-in-background";

/**
 * Reloads the session page's `loggedExercises` (sets and notes) after a
 * save; `onLoaded` runs once the reloaded props hold everything saved
 * before it.
 */
export function reloadLoggedExercises(onLoaded: () => void) {
  reloadInBackground({ only: ["loggedExercises"], onSuccess: onLoaded });
}

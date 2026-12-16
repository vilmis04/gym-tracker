import { usePage } from "@inertiajs/react";

import type { SharedUser } from "@/lib/inertia/shared-props.types";

/**
 * The signed-in user from the page's shared props, `null` when signed out.
 * In unit tests, mock `@inertiajs/react`'s `usePage`.
 */
export function useCurrentUser(): SharedUser | null {
  return usePage().props.auth.user;
}

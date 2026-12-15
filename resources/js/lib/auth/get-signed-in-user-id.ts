import "server-only";

import { auth } from "@clerk/nextjs/server";

import { isClerkConfigured } from "./clerk-env";

/**
 * The signed-in user's Clerk id from the session, for Server Components and
 * Server Actions; `null` when signed out or without Clerk keys (no Clerk
 * call then: `auth()` would throw without `clerkMiddleware`). Never take the
 * user from client input.
 */
export async function getSignedInUserId(): Promise<string | null> {
  if (!isClerkConfigured()) return null;
  const { userId } = await auth();
  return userId;
}

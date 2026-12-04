/** The part of Clerk's `useUser()` result the app reads. */
export interface MockUserState {
  isLoaded: boolean;
  isSignedIn: boolean;
  user: {
    id: string;
    fullName: string | null;
    primaryEmailAddress: { emailAddress: string } | null;
    hasImage: boolean;
    imageUrl: string;
  } | null;
}

/** The part of Clerk's `useClerk()` result the app reads. */
export interface MockClerk {
  signOut: (options: { redirectUrl: string }) => Promise<void>;
  openUserProfile: () => void;
  session: { getToken: () => Promise<string | null> } | null;
}

/** The part of Clerk's `useSignIn()` (Core 3 signal API) the app reads. */
export interface MockSignInState {
  signIn: {
    sso: (params: {
      strategy: string;
      redirectUrl: string;
      redirectCallbackUrl: string;
    }) => Promise<{ error: Error | null }>;
  };
}

/**
 * What a test's `@clerk/nextjs/server` mock answers: `auth()` gives
 * `userId` and `getToken()`, `currentUser()` gives `user` (the fields
 * `getCurrentProfile()` reads) after awaiting `beforeCurrentUser` (a test's
 * hook to change the database meanwhile).
 */
export interface MockClerkServerState {
  userId: string | null;
  token: string | null;
  beforeCurrentUser: (() => Promise<unknown>) | null;
  user: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    username: string | null;
    primaryEmailAddress: { emailAddress: string } | null;
    hasImage: boolean;
    imageUrl: string;
    updatedAt: number;
  } | null;
}

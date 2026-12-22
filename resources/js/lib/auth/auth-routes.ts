import type { Locale } from "@/lib/i18n/i18n.types";

/** Starts Google sign-in (the server redirects to Google's consent screen). */
export const GOOGLE_SIGN_IN_PATH = "/auth/google/redirect";

/** Signs out (POST); the server then opens the landing page. */
export const SIGN_OUT_PATH = "/sign-out";

export function getSignInPath(locale: Locale): string {
  return `/${locale}/sign-in`;
}

/**
 * Home, the first page of the signed-in area: where signing in ends unless
 * the user was on their way to another page.
 */
export function getHomePath(locale: Locale): string {
  return `/${locale}/dashboard`;
}

/** The public landing page, which signed-in users skip for Home. */
export function getLandingPath(locale: Locale): string {
  return `/${locale}`;
}

/** The privacy policy, for visitors and signed-in users. */
export function getPrivacyPath(locale: Locale): string {
  return `/${locale}/privacy`;
}

/** Google's own page for the account's name, photo and security. */
export const GOOGLE_ACCOUNT_URL = "https://myaccount.google.com/";

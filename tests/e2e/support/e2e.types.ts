import type { BrowserContextOptions, Page } from "@playwright/test";

/** A signed-in user with their own browser context. */
export interface Member {
  page: Page;
  id: string;
  name: string;
  email: string;
}

export type SignInMember = (
  name: string,
  contextOptions?: BrowserContextOptions,
) => Promise<Member>;

export interface MemberFixtures {
  signInMember: SignInMember;
}

export type ActionMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ActionRequest {
  method: ActionMethod;
  path: string;
  body?: unknown;
}

export interface SetValues {
  weightKg: string;
  reps: string;
}

export type SmokeLocale = "en" | "lt";

export interface KeyPage {
  path: string;
  /** The page's `<h1>`. */
  heading: string;
}

export interface AccessibilityScanOptions {
  /**
   * Scans the open menu alone. Radix hides the page behind it from screen
   * readers and keeps Tab inside, but axe knows only dialogs as modal, so
   * it would report the hidden page (docs/accessibility.md).
   */
  isMenuOpen?: boolean;
  /** Scans the toast too, instead of waiting until it is gone. */
  isToastShown?: boolean;
}

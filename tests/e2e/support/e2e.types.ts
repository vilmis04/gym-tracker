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

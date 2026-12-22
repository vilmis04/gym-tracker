import { randomUUID } from "node:crypto";

import { test as base, expect, type BrowserContext } from "@playwright/test";
import { z } from "zod";

import type { MemberFixtures, SignInMember } from "./e2e.types";

/**
 * The suite's `test`: `signInMember` signs in a fresh user through
 * `/dev/sign-in` (APP_ENV=local only) in a browser context of their own, so
 * tests share no data and can run again on the same database. An uncaught
 * error on any member's page fails the test.
 */
export const test = base.extend<MemberFixtures>({
  signInMember: async ({ browser }, provide) => {
    const contexts: BrowserContext[] = [];
    const pageErrors: string[] = [];

    const signInMember: SignInMember = async (firstName, contextOptions) => {
      // Contexts take the project's device, locale and time zone from `use`.
      const context = await browser.newContext(contextOptions);
      contexts.push(context);
      const page = await context.newPage();
      page.on("pageerror", (error) =>
        pageErrors.push(`${firstName}: ${error.stack ?? error.message}`),
      );
      const name = `${firstName} E2E`;
      const email = `e2e-${firstName.toLowerCase()}-${randomUUID()}@example.test`;
      await page.goto(
        `/dev/sign-in?${new URLSearchParams({ email, name }).toString()}`,
      );
      await expect(page).toHaveURL(HOME_URL_REGEX);
      const pageData = await page
        .locator("script[data-page]")
        .first()
        .textContent();
      const { props } = pageDataSchema.parse(JSON.parse(pageData ?? "null"));
      return { page, id: props.auth.user.id, name, email };
    };

    await provide(signInMember);
    await Promise.all(contexts.map((context) => context.close()));
    expect(pageErrors, "uncaught errors on the members' pages").toEqual([]);
  },
});

export { expect };

// "http://localhost:8000/en/dashboard", ".../lt/dashboard"
const HOME_URL_REGEX = /\/(?:en|lt)\/dashboard$/;

const pageDataSchema = z.object({
  props: z.object({
    auth: z.object({ user: z.object({ id: z.coerce.string() }) }),
  }),
});

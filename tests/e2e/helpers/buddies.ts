import { expect, type Locator, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import type { Database } from "../../../src/types/database";
import type { TestUser } from "../../factories";

/**
 * The second Clerk user of the buddy specs (E05-T02), next to `e2eUser`.
 * Like `e2eUser`, it must exist in the Clerk **dev** instance (create it
 * once in the dashboard; see tests/README.md → Signing in).
 */
export const e2eBuddyUser: Pick<TestUser, "email"> = {
  // `||`, not `??`: CI passes an unset repository variable as "".
  email:
    process.env.E2E_CLERK_BUDDY_USER_EMAIL ||
    "e2e-buddy+clerk_test@example.com",
};

/**
 * Whether the buddy specs can reset the two e2e users' connection: they
 * need the service-role key of the Supabase project the app uses (in
 * `.env.local` for a local run).
 */
export function hasSupabaseServiceRoleKey(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

export const MISSING_SERVICE_ROLE_KEY_REASON =
  "Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY of the app's Supabase project, to reset the e2e users' buddy connection.";

/**
 * Deletes every buddy connection between the users with these emails, with
 * the service role (RLS bypassed): a declined row would otherwise block a
 * new request for 30 days, and removing an accepted one through the UI
 * (E05-T04) takes several steps. Both users need a profile, i.e. one
 * signed-in page each.
 */
export async function deleteBuddyConnectionBetween(
  firstUser: Pick<TestUser, "email">,
  secondUser: Pick<TestUser, "email">,
): Promise<void> {
  const supabase = createServiceRoleClient();
  const userIds = await readUserIds([firstUser, secondUser]);
  if (userIds.length < 2) return;

  const { error } = await supabase
    .from("buddy_connections")
    .delete()
    .in("requester_id", userIds)
    .in("addressee_id", userIds);
  if (error) throw error;
}

/**
 * Opens the Add-buddy sheet on the Buddies page (already open in `page`)
 * and returns it.
 */
export async function openAddBuddySheet(page: Page): Promise<Locator> {
  const sheet = page.getByRole("dialog", { name: "Add buddy" });
  // Retried until React has hydrated the + button.
  await expect(async () => {
    // The header's +; the empty state has a second "Add buddy" button.
    await page.getByRole("button", { name: "Add buddy" }).first().click();
    await expect(sheet).toBeVisible({ timeout: 1000 });
  }).toPass();
  return sheet;
}

/**
 * Opens the Add-buddy sheet on the Buddies page (already open in `page`),
 * searches `query` and returns the sheet.
 */
export async function searchInAddBuddySheet(
  page: Page,
  query: string,
): Promise<Locator> {
  const sheet = await openAddBuddySheet(page);
  await sheet.getByRole("searchbox", { name: "Email or name" }).fill(query);
  return sheet;
}

/**
 * Sends a buddy request from the Add-buddy sheet to the user with `email`
 * (E05-T03), waits for the confirmation and closes the sheet again.
 */
export async function sendBuddyRequestFromSheet(
  page: Page,
  email: string,
): Promise<void> {
  const sheet = await searchInAddBuddySheet(page, email);
  await sheet
    .getByRole("list", { name: "People found" })
    .getByRole("button", { name: /^Send request to / })
    .click();
  await expect(page.getByText(/^Request sent to /)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
}

/**
 * A Supabase client with the service role (RLS bypassed) of the project the
 * app uses, to arrange and clean up the e2e users' data.
 */
export function createServiceRoleClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    { auth: { persistSession: false } },
  );
}

/**
 * The profile ids of the users with these emails (only those who have
 * signed in once, i.e. have a profile).
 */
export async function readUserIds(
  users: readonly Pick<TestUser, "email">[],
): Promise<string[]> {
  const { data: profiles, error } = await createServiceRoleClient()
    .from("profiles")
    .select("id")
    .in(
      "email",
      users.map(({ email }) => email.toLowerCase()),
    );
  if (error) throw error;
  return profiles.map(({ id }) => id);
}

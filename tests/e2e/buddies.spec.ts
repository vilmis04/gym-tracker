import { expect, test } from "@playwright/test";

import {
  deleteBuddyConnectionBetween,
  e2eBuddyUser,
  hasSupabaseServiceRoleKey,
  MISSING_SERVICE_ROLE_KEY_REASON,
  searchInAddBuddySheet,
} from "./helpers/buddies";
import { hasClerkTestKeys, MISSING_CLERK_KEYS_REASON } from "./helpers/clerk";
import { e2eUser, signInAs } from "./helpers/sign-in";

// E05-T02: finding a user and sending a buddy request. Needs two signed-in
// users (`e2eUser` = A, `e2eBuddyUser` = B) and the service-role key to
// reset their connection, so the file is skipped without them. Both
// projects would change the same pair at once, so it runs on desktop
// Chromium only. B sees A's request as **Accept** on A's search result;
// the incoming request cards come with E05-T03.
test.skip(!hasClerkTestKeys(), MISSING_CLERK_KEYS_REASON);
test.skip(!hasSupabaseServiceRoleKey(), MISSING_SERVICE_ROLE_KEY_REASON);
test.skip(
  ({ browserName, isMobile }) => browserName !== "chromium" || isMobile,
  "Changes the shared e2e users' connection; one project is enough.",
);
test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await deleteBuddyConnectionBetween(e2eUser, e2eBuddyUser);
});

test("A sends a request, B sees it and accepts, both see it at once", async ({
  browser,
}) => {
  const [contextOfA, contextOfB] = await Promise.all([
    browser.newContext(),
    browser.newContext(),
  ]);
  const [pageOfA, pageOfB] = await Promise.all([
    contextOfA.newPage(),
    contextOfB.newPage(),
  ]);
  // The first signed-in page creates each user's profile.
  await Promise.all([
    signInAs(pageOfA, e2eUser, { path: "/en/buddies" }),
    signInAs(pageOfB, e2eBuddyUser, { path: "/en/buddies" }),
  ]);
  await deleteBuddyConnectionBetween(e2eUser, e2eBuddyUser);

  // A partial email finds nobody; the full one finds B.
  const sheetOfA = await searchInAddBuddySheet(
    pageOfA,
    e2eBuddyUser.email.slice(0, -1),
  );
  await expect(
    sheetOfA.getByText("No one found. Check the email or try another name.", {
      exact: true,
    }),
  ).toBeVisible();
  await sheetOfA
    .getByRole("searchbox", { name: "Email or name" })
    .fill(e2eBuddyUser.email.toUpperCase());
  const rowOfB = sheetOfA
    .getByRole("list", { name: "People found" })
    .getByRole("listitem");
  await expect(rowOfB).toHaveCount(1);

  await rowOfB.getByRole("button", { name: /^Send request to / }).click();

  await expect(rowOfB.getByText("Requested", { exact: true })).toBeVisible();
  await expect(
    rowOfB.getByRole("button", { name: /^Cancel request to / }),
  ).toBeVisible();
  await expect(pageOfA.getByText(/^Request sent to /)).toBeVisible();

  // B finds A, whose request shows as Accept.
  const sheetOfB = await searchInAddBuddySheet(pageOfB, e2eUser.email);
  const rowOfA = sheetOfB
    .getByRole("list", { name: "People found" })
    .getByRole("listitem");
  await expect(rowOfA.getByText("Wants to be your gym buddy")).toBeVisible();

  await rowOfA.getByRole("button", { name: /^Accept request from / }).click();

  await expect(rowOfA.getByText("Buddies", { exact: true })).toBeVisible();
  await expect(pageOfB.getByText(/are now gym buddies$/)).toBeVisible();

  // A's next search shows B as a buddy.
  await sheetOfA
    .getByRole("searchbox", { name: "Email or name" })
    .fill(e2eBuddyUser.email);
  await expect(rowOfB.getByText("Buddies", { exact: true })).toBeVisible();

  await Promise.all([contextOfA.close(), contextOfB.close()]);
});

import { expect, test } from "@playwright/test";

import {
  hasSupabaseServiceRoleKey,
  MISSING_SERVICE_ROLE_KEY_REASON,
} from "./helpers/buddies";
import { hasClerkTestKeys, MISSING_CLERK_KEYS_REASON } from "./helpers/clerk";
import { createSessionsFor, deleteSessionsOwnedBy } from "./helpers/sessions";
import { e2eUser, signInAs } from "./helpers/sign-in";

// E07-T06: a session completed 8 days ago is locked ("Locked · completed
// …", only Session details in the menu, no Reopen); one completed 6 days
// ago can still be edited and reopened. Needs the e2e user and the
// service-role key (to backdate completed_at), so it is skipped without
// them; desktop Chromium only, as both projects would change the same user.
test.skip(!hasClerkTestKeys(), MISSING_CLERK_KEYS_REASON);
test.skip(!hasSupabaseServiceRoleKey(), MISSING_SERVICE_ROLE_KEY_REASON);
test.skip(
  ({ browserName, isMobile }) => browserName !== "chromium" || isMobile,
  "Changes the shared e2e user's sessions; one project is enough.",
);

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

test.afterAll(async () => {
  await deleteSessionsOwnedBy([e2eUser]);
});

test("a session is locked 7 days after completion", async ({ page }) => {
  await signInAs(page, e2eUser, { path: "/en/dashboard" });
  await deleteSessionsOwnedBy([e2eUser]);
  const [[lockedId], [editableId]] = await Promise.all([
    createSessionsFor({
      owner: e2eUser,
      status: "completed",
      title: "E2E locked",
      completedAt: new Date(Date.now() - 8 * DAY_MILLISECONDS),
    }),
    createSessionsFor({
      owner: e2eUser,
      status: "completed",
      title: "E2E editable",
      completedAt: new Date(Date.now() - 6 * DAY_MILLISECONDS),
    }),
  ]);

  await page.goto(`/en/sessions/${lockedId}`);
  await expect(page.getByText(/^Locked · completed /)).toBeVisible();
  await expect(
    page.getByText(
      "Sessions can be changed for 7 days after they’re completed.",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Session actions" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Session details"]);
  await page.keyboard.press("Escape");

  await page.goto(`/en/sessions/${editableId}`);
  await expect(page.getByText(/^Completed · /)).toBeVisible();
  await page.getByRole("button", { name: "Session actions" }).click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "Session details",
    "Edit details",
    "Reopen session",
  ]);
});

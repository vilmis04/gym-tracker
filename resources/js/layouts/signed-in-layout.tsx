import { type ReactNode } from "react";

import { AppShell } from "@/components/common/app-shell/app-shell";
import { ApplySavedPreferences } from "@/components/common/preferences/apply-saved-preferences";
import { PreferenceSaveToast } from "@/components/common/preferences/preference-save-toast";
import { BuddyNotifications } from "@/features/buddies/components/buddy-notifications";

/**
 * The signed-in area (`/{locale}/dashboard`, `/sessions`, …): the app shell
 * with the bottom navigation / sidebar (E02-T06). A persistent layout, so
 * it stays mounted across visits: the buddy broadcast subscription and the
 * toasts live on.
 *
 * `ApplySavedPreferences` brings the account's language and theme to this
 * device right after signing in (E04-T04); `PreferenceSaveToast` confirms
 * saving a language or theme change. `BuddyNotifications` (E05-T06) keeps
 * buddy data live and shows a toast for a new or accepted request.
 */
export function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <ApplySavedPreferences />
      <PreferenceSaveToast />
      <BuddyNotifications>{children}</BuddyNotifications>
    </AppShell>
  );
}

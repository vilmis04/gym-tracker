import { getAppPath } from "@/components/common/app-shell/nav-items";
import type { Locale } from "@/lib/i18n/i18n.types";

/**
 * The Buddies page with the Add-buddy sheet open, `/{locale}/buddies?add=1`:
 * Home's "Add a gym buddy" onboarding step (E07-T07).
 */
export function getAddBuddyPath(locale: Locale): string {
  return `${getAppPath(locale, "buddies")}?${new URLSearchParams({ [ADD_BUDDY_PARAM]: "1" })}`;
}

/** Whether a Buddies page URL (Inertia's `page.url`) asks for the Add-buddy sheet. */
export function isAddBuddyRequested(url: string): boolean {
  return new URL(url, "http://localhost").searchParams.has(ADD_BUDDY_PARAM);
}

const ADD_BUDDY_PARAM = "add";

import { useMemo } from "react";
import { useTranslations } from "use-intl";

import type { BuddyUser } from "@/features/buddies/buddies.types";

/** Stands in for whoever deleted their account (E10-T05): only that is known. */
export function useDeletedUser(): BuddyUser {
  const translate = useTranslations("common");

  return useMemo(
    () => ({ id: "", displayName: translate("deletedUser"), avatarUrl: null }),
    [translate],
  );
}

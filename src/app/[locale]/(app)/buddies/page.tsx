import { Users } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/common/page/page-header";
import { getSectionMetadata } from "@/components/common/page/section-metadata";
import { EmptyState } from "@/components/ui/empty-state";
import { AddBuddyButton } from "@/features/buddies/components/add-buddy-button";

export function generateMetadata() {
  return getSectionMetadata("buddies");
}

/**
 * Buddies: the header's round + opens the Add-buddy sheet (E05-T02). The
 * incoming request cards (E05-T03) and the buddy list (E05-T04) replace the
 * empty state.
 */
export default async function BuddiesPage() {
  const [translateNav, translateSection] = await Promise.all([
    getTranslations("nav"),
    getTranslations("buddies"),
  ]);

  return (
    <>
      <PageHeader title={translateNav("buddies")} action={<AddBuddyButton />} />
      <EmptyState
        icon={<Users aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translateSection("emptyState")}
      />
    </>
  );
}

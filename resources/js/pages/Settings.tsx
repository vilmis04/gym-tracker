import { usePage } from "@inertiajs/react";
import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { AccountCard } from "@/features/settings/components/account-card";
import { PreferencesCard } from "@/features/settings/components/preferences-card";
import { SignOutButton } from "@/features/settings/components/sign-out-button";
import { YourDataCard } from "@/features/settings/components/your-data-card";

/**
 * Settings (E04-T04): the account as Google provides it (read-only), the
 * language and theme saved to the account, the user's data (export, deletion,
 * privacy policy, E10-T05), and sign out. Opened from the avatar menu; not a navigation
 * section, so the header has a back link to Home. Only signed-in users get
 * here (the server's auth middleware).
 */
export default function SettingsPage() {
  const locale = useLocale();
  const translateNav = useTranslations("nav");
  const { user } = usePage().props.auth;

  return (
    <>
      <PageHeader
        title={translateNav("settings")}
        backHref={getAppPath(locale, "dashboard")}
      />
      <div className="flex w-full max-w-2xl flex-col gap-5">
        {user && (
          <AccountCard
            name={user.displayName}
            email={user.email}
            avatarUrl={user.avatarUrl}
          />
        )}
        <PreferencesCard />
        <YourDataCard />
        <SignOutButton />
      </div>
    </>
  );
}

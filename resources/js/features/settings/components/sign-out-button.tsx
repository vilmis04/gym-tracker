import { LogOut } from "lucide-react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/sign-out";

/**
 * Sign out at the end of the settings page, like the avatar menu's: ends
 * the session and opens the landing page in the current language.
 */
export function SignOutButton() {
  const translate = useTranslations("auth");

  return (
    <Button
      variant="secondary"
      size="lg"
      onClick={signOut}
      className="w-full sm:w-fit"
    >
      <LogOut aria-hidden="true" size={20} strokeWidth={1.5} />
      {translate("signOut")}
    </Button>
  );
}

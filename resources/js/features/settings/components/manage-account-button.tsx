import { ExternalLink, UserCog } from "lucide-react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { GOOGLE_ACCOUNT_URL } from "@/lib/auth/auth-routes";

/** Opens the Google account the name, email and photo come from. */
export function ManageAccountButton() {
  const translate = useTranslations("settings");

  return (
    <Button variant="secondary" asChild>
      <a href={GOOGLE_ACCOUNT_URL} target="_blank" rel="noopener noreferrer">
        <UserCog aria-hidden="true" size={20} strokeWidth={1.5} />
        {translate("manageAccount")}
        <ExternalLink aria-hidden="true" size={16} strokeWidth={1.5} />
      </a>
    </Button>
  );
}

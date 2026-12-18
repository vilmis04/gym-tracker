import { Link } from "@inertiajs/react";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";

import { getNewSessionPath } from "../session-paths";

/** The Sessions page header's round + (as the Buddies page's), opening the new session form. */
export function NewSessionButton() {
  const translate = useTranslations("sessions");
  const locale = useLocale();

  return (
    <Button size="icon" asChild>
      <Link
        href={getNewSessionPath(locale)}
        aria-label={translate("newSession")}
      >
        <Plus aria-hidden="true" size={20} strokeWidth={2} />
      </Link>
    </Button>
  );
}

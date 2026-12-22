import { Link } from "@inertiajs/react";
import { useLocale, useTranslations } from "use-intl";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { getPrivacyPath } from "@/lib/auth/auth-routes";
import { cn } from "@/lib/utils/cn";

/** The privacy policy in the page's language: landing, sign-in, Settings. */
export function PrivacyPolicyLink({ className }: { className?: string }) {
  const translate = useTranslations("common");
  const locale = useLocale();

  return (
    <Link
      href={getPrivacyPath(locale)}
      className={cn(
        "-my-3 inline-flex min-h-11 items-center rounded-sm text-sm font-medium underline underline-offset-4",
        FOCUS_RING_CLASS_NAME,
        className,
      )}
    >
      {translate("privacyPolicy")}
    </Link>
  );
}

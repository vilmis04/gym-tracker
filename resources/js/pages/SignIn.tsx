import { Dumbbell } from "lucide-react";
import { useTranslations } from "use-intl";

import { GoogleSignInButton } from "@/components/common/auth/google-sign-in-button";
import { LanguageSwitcher } from "@/components/common/language/language-switcher";
import { PrivacyPolicyLink } from "@/components/common/privacy/privacy-policy-link";
import { ThemeToggle } from "@/components/common/theme/theme-toggle";

/**
 * Sign-in (E04-T01): Google is the only method, so the page is one
 * "Continue with Google". A first Google sign-in creates the account: no
 * separate sign-up. Afterwards the server opens the page the visitor was on
 * their way to, else Home. The language and theme switches are here too,
 * as on the landing page, for someone who arrives from a link.
 */
export default function SignInPage() {
  const translateCommon = useTranslations("common");
  const translateAuth = useTranslations("auth");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 pt-[calc(1.75rem+env(safe-area-inset-top,0px))] pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))]">
      <div className="flex w-full max-w-sm flex-col items-center gap-6 rounded-2xl bg-surface px-6 py-8 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Dumbbell aria-hidden="true" size={24} strokeWidth={1.5} />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">{translateAuth("signIn")}</h1>
          <p className="text-muted-foreground">{translateCommon("appName")}</p>
        </div>
        <GoogleSignInButton className="w-full" />
      </div>
      <div className="flex flex-col items-center gap-4">
        <LanguageSwitcher />
        <ThemeToggle />
        <PrivacyPolicyLink className="my-0" />
      </div>
    </main>
  );
}

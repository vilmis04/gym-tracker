import { Dumbbell } from "lucide-react";
import { useTranslations } from "use-intl";

import { LanguageSwitcher } from "@/components/common/language/language-switcher";
import { PrivacyPolicyLink } from "@/components/common/privacy/privacy-policy-link";
import { ThemeToggle } from "@/components/common/theme/theme-toggle";
import { BenefitList } from "@/features/landing/components/benefit-list";
import { ContinueWithGoogle } from "@/features/landing/components/continue-with-google";

/**
 * Public landing page (E04-T05) for signed-out visitors; signed-in users
 * are sent to Home by the server. App name, one-line value proposition,
 * "Continue with Google" (the one primary action, right below it so it is
 * in view on a phone), three benefits, then the language and theme
 * switches. The switches only change this device: nobody is signed in to
 * save them for, and after signing in a brand-new account takes these
 * choices (`ApplySavedPreferences`). The link preview tags come from the
 * server (handlers/landing).
 */
export default function LandingPage() {
  const translateCommon = useTranslations("common");
  const translateLanding = useTranslations("landing");

  return (
    <main className="flex flex-1 flex-col items-center px-4 pt-[calc(2.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] lg:px-6 lg:pt-16">
      <div className="flex w-full max-w-md flex-1 flex-col gap-10 lg:max-w-4xl">
        <header className="flex flex-col items-center gap-6 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary">
            <Dumbbell aria-hidden="true" size={28} strokeWidth={1.5} />
          </span>
          <div className="flex flex-col gap-3">
            <h1 className="text-3xl font-semibold tracking-tight">
              {translateCommon("appName")}
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground">
              {translateLanding("valueProposition")}
            </p>
          </div>
          <ContinueWithGoogle />
        </header>

        <section aria-labelledby={BENEFITS_TITLE_ID}>
          <h2 id={BENEFITS_TITLE_ID} className="sr-only">
            {translateLanding("benefitsTitle")}
          </h2>
          <BenefitList />
        </section>

        <section
          aria-labelledby={PREFERENCES_TITLE_ID}
          className="mt-auto flex flex-col items-center gap-4"
        >
          <h2 id={PREFERENCES_TITLE_ID} className="sr-only">
            {translateLanding("preferencesTitle")}
          </h2>
          <LanguageSwitcher />
          <ThemeToggle />
          <PrivacyPolicyLink className="my-0" />
        </section>
      </div>
    </main>
  );
}

const BENEFITS_TITLE_ID = "landing-benefits-title";

const PREFERENCES_TITLE_ID = "landing-preferences-title";

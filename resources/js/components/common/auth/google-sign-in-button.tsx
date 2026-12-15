import { usePage } from "@inertiajs/react";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { GOOGLE_SIGN_IN_PATH } from "@/lib/auth/auth-routes";

import type { GoogleSignInButtonProps } from "./auth.types";

/**
 * "Continue with Google" in one tap: a full page navigation to the server,
 * which redirects to Google's consent screen; Google returns to
 * `/auth/google/callback`, which signs the user in (or creates them) and
 * opens Home, or the page they were on their way to. The button shows its
 * spinner while the browser leaves. When the sign-in didn't complete
 * (cancelled at Google, expired), the server comes back here and an alert
 * below the button says so.
 */
export function GoogleSignInButton({ className }: GoogleSignInButtonProps) {
  const hasFailed = usePage().flash.signInFailed === true;
  const translate = useTranslations("auth");
  const errorId = useId();
  const [isRedirecting, setIsRedirecting] = useState(false);

  useEffect(() => {
    // Back from Google's page restores this one from the back/forward
    // cache with the spinner still on; make the button usable again.
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setIsRedirecting(false);
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  const startGoogleSignIn = () => {
    setIsRedirecting(true);
    window.location.assign(GOOGLE_SIGN_IN_PATH);
  };

  return (
    <>
      <Button
        size="lg"
        className={className}
        isLoading={isRedirecting}
        loadingLabel={translate("openingGoogle")}
        aria-describedby={hasFailed ? errorId : undefined}
        onClick={startGoogleSignIn}
      >
        {translate("continueWithGoogle")}
      </Button>
      {hasFailed && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {translate("googleSignInFailed")}
        </p>
      )}
    </>
  );
}

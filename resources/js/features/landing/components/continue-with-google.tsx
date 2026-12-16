import { GoogleSignInButton } from "@/components/common/auth/google-sign-in-button";

/** The landing page's one primary action: Google sign-in in one tap. */
export function ContinueWithGoogle() {
  return <GoogleSignInButton className={BUTTON_CLASS_NAME} />;
}

// Full width in the column on phones (thumb reach), its own width from 640 px.
const BUTTON_CLASS_NAME = "w-full sm:w-auto sm:min-w-72";

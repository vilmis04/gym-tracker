import type { ThemePreference } from "@/components/common/theme/theme.types";
import type { Locale } from "@/lib/i18n/i18n.types";

/** The signed-in user as every page gets them (bootstrap/app.go → share). */
export interface SharedUser {
  id: string;
  displayName: string;
  email: string;
  /** The Google profile picture; `null` shows the initials. */
  avatarUrl: string | null;
  locale: Locale;
  theme: ThemePreference;
}

/** How browsers reach Reverb; `enabled: false` turns live updates off. */
export interface BroadcastingConfig {
  enabled: boolean;
  key: string;
  host: string;
  port: number;
  scheme: string;
  path: string;
}

/** Browser error tracking; an empty DSN turns it off. */
export interface SentryConfig {
  dsn: string;
  environment: string;
  release: string;
}

/** Props the server shares with every page. */
export interface SharedProps {
  locale: Locale;
  /** The browser's time zone from its cookie, else Europe/Vilnius. */
  timeZone: string;
  auth: { user: SharedUser | null };
  broadcasting: BroadcastingConfig;
  sentry: SentryConfig;
  devPages: boolean;
}

/**
 * Flash data of the first page after signing in (handlers/sociallogin):
 * the saved language and theme to bring to this device, both `null` for a
 * user without saved preferences (then this device's theme is saved).
 */
export interface SignedInFlash {
  savedLocale: Locale | null;
  savedTheme: ThemePreference | null;
}

export interface FlashData {
  signedIn?: SignedInFlash;
  signInFailed?: boolean;
}

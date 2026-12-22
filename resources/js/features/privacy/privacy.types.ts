import type { MessageKey } from "@/lib/i18n/i18n.types";

import type { ReactNode } from "react";

/** Who runs this instance (services.PrivacyContact in Go); empty when not set. */
export interface PrivacyContact {
  controllerName: string;
  contactEmail: string;
  /** The hosting provider and its country. */
  hosting: string;
}

export interface PrivacyPageProps {
  contact: PrivacyContact;
  /** Whether browser errors are sent to Sentry. */
  hasErrorTracking: boolean;
}

export interface PrivacySection {
  titleKey: MessageKey<"privacy">;
  paragraphs: readonly ReactNode[];
}

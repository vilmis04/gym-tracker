import { Plus } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { type ReactNode } from "react";

import { Button } from "@/components/ui/button";

import { getNewSessionPath } from "../session-paths";

import type {
  NewSessionButtonProps,
  NewSessionButtonVariant,
} from "../sessions.types";

/**
 * The way into the New session form (E07-T02): the Sessions page header's
 * round 44 px **+** (named "New session", as on the mock-up) or, with
 * `variant="labelled"`, Home's full-width primary **Start session**.
 */
export function NewSessionButton({ variant = "icon" }: NewSessionButtonProps) {
  const translate = useTranslations("sessions");
  const locale = useLocale();
  const href = getNewSessionPath(locale);

  return BUTTONS[variant]({
    href,
    label: translate(LABEL_KEYS[variant]),
  });
}

const LABEL_KEYS = {
  icon: "newSession",
  labelled: "startSession",
} as const satisfies Record<NewSessionButtonVariant, string>;

const BUTTONS = {
  icon: ({ href, label }) => (
    <Button size="icon" asChild>
      <Link href={href} aria-label={label}>
        <Plus aria-hidden="true" size={20} strokeWidth={2} />
      </Link>
    </Button>
  ),
  labelled: ({ href, label }) => (
    <Button size="lg" asChild className="w-full">
      <Link href={href}>{label}</Link>
    </Button>
  ),
} as const satisfies Record<
  NewSessionButtonVariant,
  (link: { href: string; label: string }) => ReactNode
>;

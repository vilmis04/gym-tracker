import { Link } from "@inertiajs/react";
import { Check, ChevronRight } from "lucide-react";
import { useId, useMemo } from "react";
import { useLocale, useTranslations } from "use-intl";

import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { getAddBuddyPath } from "@/features/buddies/buddy-paths";
import {
  getNewSessionPath,
  getSessionPath,
} from "@/features/sessions/session-paths";
import { cn } from "@/lib/utils/cn";

import type {
  OnboardingStep,
  OnboardingStepKey,
  OnboardingStepsProps,
} from "../home.types";

/**
 * Home's new-user steps (E07-T07), shown until the user has completed a
 * session: a card with "Add a gym buddy" (the Buddies page with the
 * Add-buddy sheet open), "Start your first session" and "Log your first
 * set" (the active session if there is one, else the new session form;
 * logging sets comes with E08). A done step gets a check instead of its
 * number and stays a link, so it can be revisited.
 */
export function OnboardingSteps({
  progress,
  activeSessionId,
}: OnboardingStepsProps) {
  const translate = useTranslations("home");
  const locale = useLocale();
  const headingId = useId();

  const steps = useMemo((): OnboardingStep[] => {
    const sessionHref =
      activeSessionId === null
        ? getNewSessionPath(locale)
        : getSessionPath(locale, activeSessionId);
    return [
      {
        key: "addBuddy",
        href: getAddBuddyPath(locale),
        isDone: progress.hasBuddy,
      },
      {
        key: "startSession",
        href: sessionHref,
        isDone: progress.hasStartedSession,
      },
      { key: "logSet", href: sessionHref, isDone: false },
    ];
  }, [locale, activeSessionId, progress]);

  return (
    <Card role="region" aria-labelledby={headingId}>
      <CardHeader>
        <CardTitle as="h2" id={headingId}>
          {translate("onboardingTitle")}
        </CardTitle>
        <CardDescription>{translate("onboardingDescription")}</CardDescription>
      </CardHeader>
      <ol className="flex flex-col">
        {steps.map(({ key, href, isDone }, index) => (
          <li key={key}>
            <Link
              href={href}
              className={cn(
                "flex min-h-13 items-center gap-3 rounded-sm py-2",
                FOCUS_RING_CLASS_NAME,
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                  isDone
                    ? "bg-primary-soft text-primary"
                    : "border border-border text-foreground",
                )}
              >
                {isDone ? (
                  <Check size={16} strokeWidth={2} />
                ) : (
                  (index + 1).toString()
                )}
              </span>
              <span
                className={cn(
                  "flex-1 text-base",
                  isDone ? "text-muted-foreground" : "text-foreground",
                )}
              >
                {translate(STEP_MESSAGE_KEYS[key])}
                {isDone && (
                  <span className="sr-only">
                    {", "}
                    {translate("onboardingStepDone")}
                  </span>
                )}
              </span>
              <ChevronRight
                aria-hidden="true"
                size={18}
                strokeWidth={1.5}
                className="text-muted-foreground"
              />
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  );
}

const STEP_MESSAGE_KEYS = {
  addBuddy: "onboardingAddBuddy",
  startSession: "onboardingStartSession",
  logSet: "onboardingLogSet",
} as const satisfies Record<OnboardingStepKey, string>;

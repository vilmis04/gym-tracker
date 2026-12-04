import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { cn } from "@/lib/utils/cn";

import type {
  OnboardingStepKey,
  OnboardingStepListProps,
  OnboardingStepState,
} from "../home.types";

/**
 * Home's "Get started" for a new user (E07-T07): the three steps as one
 * numbered list of links, each to the screen that does it. Done steps keep
 * their link but show a check and a muted title ("Done" for screen
 * readers); the next one has a filled number and `aria-current="step"`.
 * The title names each link and its line describes it.
 * Not on the canvas: rows like the Sessions list (dividers, 44 px+ targets)
 * with the pending row's chevron.
 */
export function OnboardingStepList({ steps }: OnboardingStepListProps) {
  const translate = useTranslations("home");

  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col gap-1">
      <h2 id={HEADING_ID} className="text-sm font-medium text-muted-foreground">
        {translate("onboardingTitle")}
      </h2>
      <ol className="flex flex-col">
        {steps.map(({ key, state, href }, index) => (
          <li key={key} className="border-b border-border last:border-b-0">
            <Link
              href={href}
              aria-current={state === "next" ? "step" : undefined}
              aria-labelledby={`${HEADING_ID}-${key}`}
              aria-describedby={`${HEADING_ID}-${key}-description`}
              className={cn(
                "flex min-h-18 items-center gap-4 rounded-md py-3 text-foreground",
                FOCUS_RING_CLASS_NAME,
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                  MARKER_CLASS_NAMES[state],
                )}
              >
                {state === "done" ? (
                  <Check size={20} strokeWidth={1.5} />
                ) : (
                  index + 1
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span
                  id={`${HEADING_ID}-${key}`}
                  className={cn(
                    "font-medium",
                    state === "done" && "text-muted-foreground",
                  )}
                >
                  {translate(STEP_MESSAGE_KEYS[key].title)}
                  {state === "done" && (
                    <span className="sr-only">
                      {`, ${translate("onboardingStepDone")}`}
                    </span>
                  )}
                </span>
                <span
                  id={`${HEADING_ID}-${key}-description`}
                  className="text-sm text-muted-foreground"
                >
                  {translate(STEP_MESSAGE_KEYS[key].description)}
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                size={20}
                strokeWidth={1.5}
                className="shrink-0 text-muted-foreground"
              />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

const HEADING_ID = "home-onboarding-heading";

const MARKER_CLASS_NAMES = {
  done: "bg-primary-soft text-primary",
  next: "bg-primary text-primary-foreground",
  upcoming: "border border-input text-muted-foreground",
} as const satisfies Record<OnboardingStepState, string>;

const STEP_MESSAGE_KEYS = {
  addBuddy: {
    title: "onboardingAddBuddy",
    description: "onboardingAddBuddyDescription",
  },
  startSession: {
    title: "onboardingStartSession",
    description: "onboardingStartSessionDescription",
  },
  logSet: {
    title: "onboardingLogSet",
    description: "onboardingLogSetDescription",
  },
} as const satisfies Record<
  OnboardingStepKey,
  { title: string; description: string }
>;

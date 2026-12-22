import { Link, usePage } from "@inertiajs/react";
import { ChevronLeft } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { LanguageSwitcher } from "@/components/common/language/language-switcher";
import { MAIN_CONTENT_ID } from "@/components/common/page/main-content-id";
import { ThemeToggle } from "@/components/common/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import type {
  PrivacyPageProps,
  PrivacySection,
} from "@/features/privacy/privacy.types";
import { getLandingPath } from "@/lib/auth/auth-routes";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

/**
 * The privacy policy (E10-T05), readable without signing in: what is stored,
 * who sees it, how long it stays and what the user can do. It states what the
 * code does (docs/privacy.md lists where), so a change there may need a
 * change here and a new `LAST_UPDATED`. Who runs the instance comes from the
 * server's environment, with a neutral sentence when it isn't set.
 */
export default function PrivacyPage({
  contact,
  hasErrorTracking,
}: PrivacyPageProps) {
  const translate = useTranslations("privacy");
  const translateCommon = useTranslations("common");
  const locale = useLocale();
  const format = useFormat();
  const { user } = usePage().props.auth;
  const { controllerName, contactEmail, hosting } = contact;

  const sections: readonly PrivacySection[] = [
    {
      titleKey: "controllerTitle",
      paragraphs: [
        controllerName === ""
          ? translate("controllerUnnamed")
          : translate("controllerNamed", { name: controllerName }),
        contactEmail === ""
          ? translate("contactMissing")
          : translate.rich("contactEmail", {
              address: contactEmail,
              email: (chunks) => (
                <a
                  href={`mailto:${contactEmail}`}
                  className={cn(
                    "rounded-sm font-medium break-all text-foreground underline underline-offset-4",
                    FOCUS_RING_CLASS_NAME,
                  )}
                >
                  {chunks}
                </a>
              ),
            }),
      ],
    },
    {
      titleKey: "storedTitle",
      paragraphs: [
        translate("storedGoogle"),
        translate("storedTraining"),
        translate("storedPeople"),
        translate("storedTechnical"),
      ],
    },
    { titleKey: "purposeTitle", paragraphs: [translate("purpose")] },
    {
      titleKey: "visibleTitle",
      paragraphs: [
        translate("visibleEveryone"),
        translate("visibleInvited"),
        translate("visibleMembers"),
        translate("visibleLastAttempt"),
        translate("visibleProgress"),
      ],
    },
    {
      titleKey: "processorsTitle",
      paragraphs: [
        translate("processorGoogle"),
        hosting === ""
          ? translate("processorHostingUnnamed")
          : translate("processorHostingNamed", { hosting }),
        ...(hasErrorTracking ? [translate("processorSentry")] : []),
      ],
    },
    {
      titleKey: "retentionTitle",
      paragraphs: [
        translate("retentionAccount"),
        translate("retentionTechnical"),
        translate("retentionBackups"),
      ],
    },
    {
      titleKey: "deletionTitle",
      paragraphs: [
        translate("deletionOwn"),
        translate("deletionShared"),
        translate("deletionCatalog"),
      ],
    },
    { titleKey: "cookiesTitle", paragraphs: [translate("cookies")] },
    {
      titleKey: "rightsTitle",
      paragraphs: [translate("rightsSettings"), translate("rightsComplaint")],
    },
  ];

  return (
    <main
      id={MAIN_CONTENT_ID}
      tabIndex={-1}
      className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 pt-[calc(1.75rem+env(safe-area-inset-top,0px))] pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] outline-none lg:px-6 lg:pt-10"
    >
      <header className="flex flex-col gap-3">
        <div className="flex min-h-11 items-center gap-2">
          <Button variant="ghost" size="icon" asChild className="-ml-3">
            <Link
              href={
                user === null
                  ? getLandingPath(locale)
                  : getAppPath(locale, "settings")
              }
              aria-label={translateCommon("back")}
            >
              <ChevronLeft aria-hidden="true" size={24} strokeWidth={1.5} />
            </Link>
          </Button>
          <h1 className="text-2xl font-semibold tracking-tight lg:text-3xl">
            {translate("title")}
          </h1>
        </div>
        <p>{translate("intro")}</p>
        <p className="text-sm text-muted-foreground">
          {translate("updated", { date: format.date(LAST_UPDATED) })}
        </p>
      </header>

      {sections.map(({ titleKey, paragraphs }) => (
        <section key={titleKey} className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{translate(titleKey)}</h2>
          {paragraphs.map((paragraph, index) => (
            <p key={index} className="text-muted-foreground">
              {paragraph}
            </p>
          ))}
        </section>
      ))}

      <footer className="flex flex-col items-center gap-4 border-t border-border pt-8">
        <LanguageSwitcher />
        <ThemeToggle />
      </footer>
    </main>
  );
}

// Noon, so it is the same day in every time zone near the readers'.
const LAST_UPDATED = new Date("2026-12-22T12:00:00Z");

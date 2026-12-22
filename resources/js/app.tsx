import "../css/app.css";

import { createInertiaApp, type ResolvedComponent } from "@inertiajs/react";

import { RootLayout } from "@/layouts/root-layout";
import { SignedInLayout } from "@/layouts/signed-in-layout";
import { loadMessages } from "@/lib/i18n/load-messages";
import { DEFAULT_LOCALE } from "@/lib/i18n/locales";
import { keepHeadCurrent } from "@/lib/inertia/keep-head-current";
import { watchForEarlyErrors } from "@/lib/sentry/error-reporting";
import { watchForInstallPrompt } from "@/lib/web-app/install-prompt";

watchForEarlyErrors();
watchForInstallPrompt();
keepHeadCurrent();

const PAGES = import.meta.glob<ResolvedComponent>("./pages/**/*.tsx", {
  import: "default",
});

/** Pages of the signed-in area, rendered in the app shell. */
const SIGNED_IN_PAGES = new Set([
  "Home",
  "Sessions",
  "Progress",
  "Buddies",
  "BuddyInvite",
  "Settings",
  "ExerciseLibrary",
  "ExerciseDetail",
  "SessionNew",
  "Session",
  "SessionSummary",
  "ExerciseProgress",
]);

void createInertiaApp({
  // The page and its language's messages, side by side.
  resolve: async (name, page) => {
    const loadPage = PAGES[`./pages/${name}.tsx`];
    if (loadPage === undefined) throw new Error(`Unknown page ${name}`);
    const [component] = await Promise.all([
      loadPage(),
      loadMessages(page?.props.locale ?? DEFAULT_LOCALE),
    ]);
    return component;
  },
  serverHead: true,
  progress: { color: "var(--primary)", delay: 250 },
  layout: (name) =>
    SIGNED_IN_PAGES.has(name) ? [RootLayout, SignedInLayout] : RootLayout,
});

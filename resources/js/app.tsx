import "../css/app.css";

import { createInertiaApp } from "@inertiajs/react";

import { RootLayout } from "@/layouts/root-layout";
import { SignedInLayout } from "@/layouts/signed-in-layout";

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
  serverHead: true,
  progress: { color: "var(--primary)", delay: 250 },
  layout: (name) =>
    SIGNED_IN_PAGES.has(name) ? [RootLayout, SignedInLayout] : RootLayout,
});

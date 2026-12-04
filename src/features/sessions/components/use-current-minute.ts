"use client";

import { useSyncExternalStore } from "react";

/**
 * The current time to the minute, kept up to date while the page is open
 * (the New session form's "Now · Tuesday 18:05" and default title), or
 * `null` on the server and during hydration, so the HTML never disagrees
 * with the first client render about the minute.
 */
export function useCurrentMinute(): Date | null {
  const minute = useSyncExternalStore(
    subscribeToClock,
    getCurrentMinute,
    getNoMinute,
  );
  return minute === null ? null : new Date(minute * MINUTE_MILLISECONDS);
}

const MINUTE_MILLISECONDS = 60 * 1000;

// Often enough that the shown minute is at most a few seconds late.
const CLOCK_CHECK_MILLISECONDS = 5 * 1000;

const subscribeToClock = (onChange: () => void) => {
  const interval = setInterval(onChange, CLOCK_CHECK_MILLISECONDS);
  return () => clearInterval(interval);
};

// A number, so React sees no change until the minute does.
const getCurrentMinute = () => Math.floor(Date.now() / MINUTE_MILLISECONDS);

const getNoMinute = () => null;

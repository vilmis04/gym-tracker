import { useEffect, useRef, useState } from "react";

import { usePathname } from "@/lib/navigation/use-pathname";

import { MAIN_CONTENT_ID } from "./main-content-id";

/**
 * Makes an Inertia visit feel like a page load to a screen reader and the
 * keyboard (E10-T02): the new page's title is announced, and when the
 * pressed link went away with the old page, focus moves to the new page's
 * content instead of being lost. A page that takes the focus itself, or a
 * link that stays (the navigation), keeps it.
 */
export function PageAnnouncer() {
  const pathname = usePathname();
  const announcedPathnameRef = useRef(pathname);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    // The first page is announced by the browser.
    if (announcedPathnameRef.current === pathname) return;
    // Inertia sets the new title, and the page its own focus, after this.
    const timer = window.setTimeout(() => {
      announcedPathnameRef.current = pathname;
      setAnnouncement(document.title);
      const { activeElement, body } = document;
      if (activeElement === null || activeElement === body) {
        document
          .getElementById(MAIN_CONTENT_ID)
          ?.focus({ preventScroll: true });
      }
    }, SETTLE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return (
    <p role="status" className="sr-only">
      {announcement}
    </p>
  );
}

const SETTLE_DELAY_MS = 100;

import { type ReactNode } from "react";

export interface PageHeaderProps {
  /**
   * The page's `<h1>`: text, or a control that says and switches what the
   * page is about (the exercise on its progress page, E09-T03).
   */
  title: ReactNode;
  /**
   * Detail pages only: where the back button leads (the parent page, e.g.
   * `/lt/sessions` from a session). A link, not `history.back()`, so it also
   * works when the page was opened directly.
   */
  backHref?: string;
  /**
   * A line under the title, e.g. a session's "Active · 42 min" (E07-T05).
   * Not part of the heading.
   */
  subtitle?: ReactNode;
  /**
   * The page's main action, next to the avatar menu, e.g. the Buddies
   * page's round "Add buddy" button (E05-T02).
   */
  action?: ReactNode;
}

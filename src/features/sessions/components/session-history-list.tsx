import { History } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { showToast } from "@/components/ui/toast";
import { runAction } from "@/lib/actions/run-action";
import { errorMessageKey } from "@/lib/errors";
import { useFormat } from "@/lib/i18n/format/use-format";

import { loadSessionHistoryPage } from "../actions";
import { getSessionStart } from "../session-start";
import { NewSessionButton } from "./new-session-button";
import { SessionRow } from "./session-row";
import { useSessionRowDetails } from "./use-session-row-details";

import type {
  SessionHistoryItem,
  SessionHistoryListProps,
  SessionHistoryPage,
} from "../sessions.types";

/**
 * The History tab (E07-T03): completed and cancelled sessions, newest first,
 * under month headings ("November 2026"), cancelled ones muted with
 * "Cancelled". The server renders the first page; the next one loads when
 * **Show more** at the end of the list scrolls into view (or is pressed),
 * 20 at a time, after the last loaded session (keyset cursor), so nothing
 * repeats. Empty: "Sessions you complete will appear here." with **Start
 * session**.
 *
 * Loaded pages survive a re-render of the page (a refresh when the tab
 * comes back): the new first page is put in front and sessions it already
 * has aren't shown twice.
 */
export function SessionHistoryList({ firstPage }: SessionHistoryListProps) {
  const translate = useTranslations();
  const format = useFormat();
  const { describeSession } = useSessionRowDetails();
  // Pages loaded after the first; `null` until the first load.
  const [loadedPages, setLoadedPages] = useState<SessionHistoryPage | null>(
    null,
  );
  const [shownFirstPage, setShownFirstPage] = useState(firstPage);
  const [isLoading, startLoading] = useTransition();
  const isLoadingRef = useRef(false);
  const showMoreRef = useRef<HTMLButtonElement>(null);

  // A refreshed first page: keep the sessions of the previous one after
  // it, so nothing between it and the loaded pages goes missing.
  if (firstPage !== shownFirstPage) {
    setShownFirstPage(firstPage);
    if (loadedPages !== null) {
      setLoadedPages({
        ...loadedPages,
        sessions: getUniqueSessions([
          ...shownFirstPage.sessions,
          ...loadedPages.sessions,
        ]),
      });
    }
  }

  const nextCursor =
    loadedPages === null ? firstPage.nextCursor : loadedPages.nextCursor;
  const monthGroups = useMemo(
    () =>
      groupByMonth(
        getUniqueSessions([
          ...firstPage.sessions,
          ...(loadedPages?.sessions ?? []),
        ]),
        (session) => format.monthYear(getSessionStart(session)),
      ),
    [firstPage, loadedPages, format],
  );

  const loadMore = () => {
    if (nextCursor === null || isLoadingRef.current) return;
    isLoadingRef.current = true;
    startLoading(async () => {
      const result = await runAction(() =>
        loadSessionHistoryPage({ cursor: nextCursor }),
      );
      isLoadingRef.current = false;
      if (!result.ok) {
        showToast(translate(errorMessageKey[result.error]));
        return;
      }
      setLoadedPages((current) => ({
        sessions: [...(current?.sessions ?? []), ...result.data.sessions],
        nextCursor: result.data.nextCursor,
      }));
    });
  };

  const loadMoreWhenInView = useEffectEvent(loadMore);

  // A new observer per cursor: it reports at once whether **Show more** is
  // still in view after a page was added (a short page on a tall screen).
  useEffect(() => {
    const button = showMoreRef.current;
    if (nextCursor === null || button === null) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) loadMoreWhenInView();
      },
      { rootMargin: LOAD_AHEAD_MARGIN },
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, [nextCursor]);

  if (monthGroups.length === 0) {
    return (
      <EmptyState
        icon={<History aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translate("sessions.historyEmpty")}
        action={<NewSessionButton variant="compact" />}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {monthGroups.map(({ month, sessions }, index) => (
        // The same month can't repeat, but a key mustn't rely on it.
        <section key={`${index}-${month}`} className="flex flex-col gap-1">
          <h2 className="text-sm font-medium text-muted-foreground">{month}</h2>
          <ul className="flex flex-col">
            {sessions.map((session) => (
              <SessionRow
                key={session.id}
                session={session}
                details={describeSession(session)}
                label={session.status === "cancelled" ? "cancelled" : undefined}
              />
            ))}
          </ul>
        </section>
      ))}
      {nextCursor !== null && (
        <Button
          ref={showMoreRef}
          variant="ghost"
          onClick={loadMore}
          isLoading={isLoading}
          loadingLabel={translate("sessions.loadingMoreSessions")}
          className="self-center"
        >
          {translate("sessions.showMoreSessions")}
        </Button>
      )}
    </div>
  );
}

// Starts loading a little before **Show more** is on screen.
const LOAD_AHEAD_MARGIN = "200px";

// The first copy of a session wins: the freshest page comes first.
const getUniqueSessions = (sessions: readonly SessionHistoryItem[]) => {
  const sessionsById = new Map<string, SessionHistoryItem>();
  for (const session of sessions) {
    if (!sessionsById.has(session.id)) sessionsById.set(session.id, session);
  }
  return [...sessionsById.values()];
};

// Consecutive sessions of the same month share a heading.
const groupByMonth = (
  sessions: readonly SessionHistoryItem[],
  getMonth: (session: SessionHistoryItem) => string,
) => {
  const groups: { month: string; sessions: SessionHistoryItem[] }[] = [];
  for (const session of sessions) {
    const month = getMonth(session);
    const lastGroup = groups.at(-1);
    if (lastGroup?.month === month) lastGroup.sessions.push(session);
    else groups.push({ month, sessions: [session] });
  }
  return groups;
};

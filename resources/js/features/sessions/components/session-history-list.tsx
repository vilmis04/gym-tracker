import { InfiniteScroll, Link } from "@inertiajs/react";
import { History } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

import { getNewSessionPath } from "../session-paths";
import { SessionRow } from "./session-row";

import type { SessionHistoryListProps } from "../sessions.types";

/**
 * The History tab (E07-T03): completed and cancelled sessions, newest
 * first, 20 at a time, as the exercise library loads (E06-T07): the next
 * page loads as the end of the list comes within 800 px (Inertia's
 * <InfiniteScroll>), and **Load more** does the same for keyboard and
 * screen reader users. Pages are keyset pages (?cursor=), so a session
 * finished meanwhile never repeats a row; the URL keeps only the tab.
 *
 * The progress overview lists its sessions with it too (E09-T05): `pageProp`
 * names the page prop the sessions come in.
 */
export function SessionHistoryList({
  sessions,
  pageProp = "history",
}: SessionHistoryListProps) {
  const translate = useTranslations("sessions");
  const locale = useLocale();

  return (
    <div className="flex flex-col">
      <p role="status" className="sr-only">
        {translate("historyShownCount", { count: sessions.length })}
      </p>
      {sessions.length === 0 && (
        <EmptyState
          icon={<History aria-hidden="true" size={20} strokeWidth={1.5} />}
          message={translate("historyEmpty")}
          action={
            <Button variant="secondary" asChild>
              <Link href={getNewSessionPath(locale)}>
                {translate("startSession")}
              </Link>
            </Button>
          }
        />
      )}
      <InfiniteScroll
        data={pageProp}
        as="ul"
        buffer={NEXT_PAGE_BUFFER_PX}
        preserveUrl
        onlyNext
        aria-label={translate("historyListLabel")}
        className="flex flex-col"
        next={({ hasMore, loading, fetch }) =>
          hasMore && (
            <div className="flex justify-center py-4">
              <Button
                variant="secondary"
                onClick={fetch}
                isLoading={loading}
                loadingLabel={translate("historyLoading")}
              >
                {translate("historyLoadMore")}
              </Button>
            </div>
          )
        }
      >
        {sessions.map((session) => (
          <SessionRow key={session.id} session={session} tab="history" />
        ))}
      </InfiniteScroll>
    </div>
  );
}

// Starts loading the next page about two screens before the end.
const NEXT_PAGE_BUFFER_PX = 800;

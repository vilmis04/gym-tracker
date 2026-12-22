import { CloudOff, Search, SearchX } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessageKey, ErrorCode } from "@/lib/errors";

import { useUserSearch } from "./use-user-search";
import { UserSearchResultRow } from "./user-search-result-row";

import type { SearchResultsProps, UserSearchProps } from "../buddies.types";

/**
 * The Add-buddy sheet's search (E05-T02): one field ("Search by full email
 * or name"), then calm idle / loading / no-result / error states or the
 * people found, each with the action for their relation. `idleContent`
 * (E05-T03: the sent requests) shows below the idle state, so it makes room
 * for the results as soon as a search starts.
 */
export function UserSearch({ idleContent }: UserSearchProps) {
  const translate = useTranslations("buddies");
  const [query, setQuery] = useState("");
  const search = useUserSearch(query);

  return (
    <div className="flex flex-col gap-4">
      <FormField
        label={translate("searchLabel")}
        help={translate("searchHint")}
      >
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          // The browser's own clear button ignores the theme; the sheet's
          // × and select-all + delete do the same.
          className="[&::-webkit-search-cancel-button]:appearance-none"
        />
      </FormField>
      <SearchResults search={search} />
      {search.status === "idle" && idleContent}
    </div>
  );
}

const SearchResults = ({ search }: SearchResultsProps) => {
  const translate = useTranslations("buddies");
  const translateCommon = useTranslations("common");
  const translateError = useTranslations();
  const { status, users, error, setRelation, refresh, retry } = search;
  const errorText = translateError(
    error === ErrorCode.TOO_MANY_REQUESTS
      ? errorMessageKey[error]
      : "buddies.searchFailed",
  );

  const statusText = {
    idle: "",
    loading: translateCommon("loading"),
    error: errorText,
    success:
      users.length === 0
        ? translate("searchNoResults")
        : translate("searchResultCount", { count: users.length }),
  }[status];

  const renderContent = () => {
    switch (status) {
      case "idle":
        return (
          <EmptyState
            icon={<Search {...EMPTY_STATE_ICON_PROPS} />}
            message={translate("searchIdle")}
          />
        );
      case "loading":
        return <SearchResultsSkeleton />;
      case "error":
        return (
          <EmptyState
            icon={<CloudOff {...EMPTY_STATE_ICON_PROPS} />}
            message={errorText}
            action={
              <Button variant="secondary" size="sm" onClick={retry}>
                {translateCommon("tryAgain")}
              </Button>
            }
          />
        );
      case "success":
        if (users.length === 0)
          return (
            <EmptyState
              icon={<SearchX {...EMPTY_STATE_ICON_PROPS} />}
              message={translate("searchNoResults")}
            />
          );
        return (
          <ul aria-label={translate("searchResults")} className="flex flex-col">
            {users.map((user) => (
              <UserSearchResultRow
                key={user.id}
                user={user}
                onRelationChange={setRelation}
                onRelationOutdated={refresh}
              />
            ))}
          </ul>
        );
    }
  };

  return (
    <div aria-busy={status === "loading"}>
      <p role="status" className="sr-only">
        {statusText}
      </p>
      {renderContent()}
    </div>
  );
};

const SearchResultsSkeleton = () => (
  <ul aria-hidden="true" className="flex flex-col">
    {SKELETON_ROW_KEYS.map((key) => (
      <li key={key} className="flex min-h-17 items-center gap-3 py-3">
        <Skeleton className="size-10 shrink-0 rounded-full" />
        <Skeleton className="h-4 w-36" />
      </li>
    ))}
  </ul>
);

const SKELETON_ROW_KEYS = ["first", "second", "third"] as const;

const EMPTY_STATE_ICON_PROPS = {
  "aria-hidden": true,
  size: 20,
  strokeWidth: 1.5,
} as const;

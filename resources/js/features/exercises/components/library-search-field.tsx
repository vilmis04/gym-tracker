import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { Input } from "@/components/ui/input";

import { toLibraryQuery } from "../library-url";

import type { LibrarySearchFieldProps } from "../library.types";

/**
 * The library's search field (E06-T07): a plain input (the list below is
 * the result, so no Combobox). The search goes out 300 ms after the last
 * keystroke, once it has 2 characters (or is cleared). When the URL brings
 * another search (Back), the field shows it.
 */
export function LibrarySearchField({
  filters,
  onSearch,
}: LibrarySearchFieldProps) {
  const translate = useTranslations("exercises");
  const [text, setText] = useState(filters.q);
  const [shownQuery, setShownQuery] = useState(filters.q);
  const timeoutRef = useRef<number | undefined>(undefined);

  // The URL changed the search (Back, a cleared filter): show it, unless it
  // is what is being typed.
  if (filters.q !== shownQuery) {
    setShownQuery(filters.q);
    if (toLibraryQuery(text) !== filters.q) setText(filters.q);
  }

  useEffect(() => () => window.clearTimeout(timeoutRef.current), []);

  const changeText = (nextText: string) => {
    setText(nextText);
    window.clearTimeout(timeoutRef.current);
    const query = toLibraryQuery(nextText);
    if (query === filters.q) return;
    timeoutRef.current = window.setTimeout(
      () => onSearch(query),
      SEARCH_DELAY_MS,
    );
  };

  return (
    <div className="relative">
      <Search
        aria-hidden="true"
        size={20}
        strokeWidth={1.5}
        className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        value={text}
        onChange={(event) => changeText(event.target.value)}
        aria-label={translate("librarySearchLabel")}
        placeholder={translate("pickerSearchPlaceholder")}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        maxLength={SEARCH_MAX_LENGTH}
        // The browser's own clear button ignores the theme (as in the
        // buddy search).
        className="pl-12 [&::-webkit-search-cancel-button]:appearance-none"
      />
    </div>
  );
}

const SEARCH_DELAY_MS = 300;
// The server's rule (libraryParams in handlers/exercises).
const SEARCH_MAX_LENGTH = 100;

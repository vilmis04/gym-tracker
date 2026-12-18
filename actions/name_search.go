package actions

import (
	"context"

	"go.laravel.com/db"
)

// The exercise and machine searches rank names the same way (E06-T02,
// E06-T06): this file holds what they share.

// catalogSearchMinQueryLength: shorter queries match too much to rank
// usefully, so they find nothing and the pickers show their suggestions
// instead. The frontend mirrors it (CATALOG_SEARCH_MIN_QUERY_LENGTH
// in features/exercises/catalog-query.ts).
const catalogSearchMinQueryLength = 2

// nameTrigramThreshold is the least word similarity of a typo match:
// "benhc" shares half its trigrams with "bench".
const nameTrigramThreshold = "0.3"

// fuzzyMinQueryLength is the shortest query matched by trigram similarity and
// in descriptions: two letters share a trigram with every word that starts
// with the first one ("bi" with "bench"), and a 2-letter infix ("pr") is in
// nearly every description, with no trigram for the index to use.
const fuzzyMinQueryLength = 3

// nameSearch is a query prepared for nameSearchInputSQL: normalized like
// the name_normalized columns, with its like patterns.
type nameSearch struct {
	term          string
	pattern       string
	canMatchFuzzy bool
}

// prepareNameSearch normalizes the canonical query in SQL (lower(f_unaccent))
// and sets the trigram threshold for the caller's transaction only, so <%
// finds names whose closest word is at least that similar through the
// trigram indexes. Call it inside db.Transaction.
func prepareNameSearch(ctx context.Context, query string) (nameSearch, error) {
	_, err := db.Exec(ctx, "select set_config('pg_trgm.word_similarity_threshold', ?, true)", nameTrigramThreshold)
	if err != nil {
		return nameSearch{}, err
	}

	term, err := db.SelectOne[string](ctx, "select lower(f_unaccent(?))", query)
	if err != nil {
		return nameSearch{}, err
	}

	return nameSearch{
		term:          term,
		pattern:       escapeLike(term),
		canMatchFuzzy: len([]rune(term)) >= fuzzyMinQueryLength,
	}, nil
}

// bindings are the values of nameSearchInputSQL, in its order.
func (s nameSearch) bindings(pageSize int) []any {
	return []any{s.term, s.pattern + "%", "% " + s.pattern + "%", "%" + s.pattern + "%", s.canMatchFuzzy, pageSize}
}

// nameSearchInputSQL is the input CTE of a ranked name search. The values
// are columns of a subquery the planner inlines, so each condition compares
// a column with a constant and can use the trigram indexes. Bindings:
// nameSearch.bindings.
const nameSearchInputSQL = `
	input as not materialized (
		select ?::text as term, ?::text as prefix, ?::text as word_prefix, ?::text as infix,
			?::boolean as can_match_fuzzy, ?::int as page_size
	)`

// nameMatchesSQL ranks the rows of a names CTE (entry_id, name_normalized:
// every name of an entry, e.g. its own and its translations') against the
// input CTE, into name_matches (entry_id, score, is_exact_match), one row
// per matching name. Scores: exact name 4, name prefix 3.5, word prefix 3,
// trigram 2 + the mean of word and whole-name similarity (under 3).
//
// The trigram tier only runs when the prefix tiers found fewer names than
// the page holds, since none of its rows could rank into the page
// otherwise: a common word ("press") then costs no trigram matching.
const nameMatchesSQL = `
	prefix_matches as (
		select names.entry_id,
			max(case
				when names.name_normalized = input.term then 4
				when names.name_normalized like input.prefix then 3.5
				else 3
			end) as score,
			bool_or(names.name_normalized = input.term) as is_exact_match
		from input, names
		where names.name_normalized like input.prefix or names.name_normalized like input.word_prefix
		group by names.entry_id
	),
	trigram_matches as (
		select names.entry_id,
			2 + least(0.99, max(
				word_similarity(input.term, names.name_normalized) + similarity(input.term, names.name_normalized)
			) / 2) as score,
			false as is_exact_match
		from input, names
		where input.can_match_fuzzy
			and (select count(*) from prefix_matches) < input.page_size
			and input.term <% names.name_normalized
		group by names.entry_id
	),
	name_matches as (
		select * from prefix_matches
		union all
		select * from trigram_matches
	)`

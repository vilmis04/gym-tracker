package actions

import (
	"context"

	"go.laravel.com/db"
	"uuid"
)

const (
	ExerciseSearchDefaultLimit  = 20
	RecentExercisesDefaultLimit = 8
	// ExerciseSuggestionsDefaultLimit is how many exercises the picker shows
	// before anything is typed.
	ExerciseSuggestionsDefaultLimit = 8
	// ExerciseListMaxLimit caps how many rows one search or recents request
	// returns.
	ExerciseListMaxLimit = 50
)

// exerciseSearchMinQueryLength: shorter queries match too much to rank
// usefully, so they find nothing and the picker shows recent exercises
// instead (the suggestions). The frontend mirrors it (EXERCISE_SEARCH_MIN_QUERY_LENGTH).
const exerciseSearchMinQueryLength = 2

// exerciseTrigramThreshold is the least word similarity of a typo match:
// "benhc" shares half its trigrams with "bench".
const exerciseTrigramThreshold = "0.3"

// fuzzyMinQueryLength is the shortest query matched by trigram similarity and
// in descriptions: two letters share a trigram with every word that starts
// with the first one ("bi" with "bench"), and a 2-letter infix ("pr") is in
// nearly every description, with no trigram for the index to use.
const fuzzyMinQueryLength = 3

// ExerciseSummary is an exercise as lists show it: the names in the reader's
// language, its machine and tags, so a result needs no further request.
type ExerciseSummary struct {
	ID uuid.UUID `json:"id"`
	// Name is the name the exercise was created with.
	Name string `json:"name"`
	// DisplayName is the translation for the locale, else Name.
	DisplayName string     `json:"displayName"`
	MachineID   *uuid.UUID `json:"machineId"`
	// MachineName is the machine's translation for the locale, else its name.
	MachineName *string                     `json:"machineName"`
	Tags        db.JSON[[]ExerciseTagLabel] `json:"tags"`
}

// ExerciseTagLabel is one of an exercise's tags with its label for the locale.
type ExerciseTagLabel struct {
	Slug  string `json:"slug"`
	Label string `json:"label"`
}

// ExerciseMatch is a search result; a higher Score ranks first.
type ExerciseMatch struct {
	ExerciseSummary
	Score float64 `json:"score"`
	// IsExactMatch: a name or translation equals the query ignoring case,
	// accents and spacing, so the picker offers no "Create".
	IsExactMatch bool `json:"isExactMatch"`
}

// ExerciseSuggestionSource says what the suggestions are: the user's recent
// exercises, or popular seeded ones for a user who has logged none.
type ExerciseSuggestionSource string

const (
	ExerciseSuggestionsRecent  ExerciseSuggestionSource = "recent"
	ExerciseSuggestionsPopular ExerciseSuggestionSource = "popular"
)

// ExerciseSuggestions are the exercises the picker offers before anything is
// typed, with where they come from (the picker's heading names it).
type ExerciseSuggestions struct {
	Source    ExerciseSuggestionSource `json:"source"`
	Exercises []ExerciseSummary        `json:"exercises"`
}

// SearchExercises finds catalog exercises by any of their names (the one
// they were created with and every translation) ignoring case and accents,
// ranked: an exact name, then a name that starts with the query, then a word
// of the name that does, then names within trigram similarity 0.3 (typos),
// then descriptions containing the query. Equal scores rank the exercises
// userID used most recently first, then alphabetically by display name. A
// query shorter than exerciseSearchMinQueryLength finds nothing; trigram and
// description matching need fuzzyMinQueryLength.
func SearchExercises(ctx context.Context, userID int64, locale, query string, limit int) ([]ExerciseMatch, error) {
	query = canonicalName(query)
	if len([]rune(query)) < exerciseSearchMinQueryLength {
		return []ExerciseMatch{}, nil
	}

	return db.TransactionValue(ctx, func(ctx context.Context) ([]ExerciseMatch, error) {
		// For this transaction only: <% then finds names whose closest word
		// is at least this similar, through the trigram indexes.
		_, err := db.Exec(ctx, "select set_config('pg_trgm.word_similarity_threshold', ?, true)", exerciseTrigramThreshold)
		if err != nil {
			return nil, err
		}

		term, err := db.SelectOne[string](ctx, "select lower(f_unaccent(?))", query)
		if err != nil {
			return nil, err
		}

		pattern := escapeLike(term)
		canMatchFuzzy := len([]rune(term)) >= fuzzyMinQueryLength

		return db.Select[ExerciseMatch](ctx, searchExercisesSQL,
			term, pattern+"%", "% "+pattern+"%", "%"+pattern+"%", canMatchFuzzy, limit, locale, userID)
	})
}

// RecentExercises lists the exercises userID used, most recent first, each
// once.
func RecentExercises(ctx context.Context, userID int64, locale string, limit int) ([]ExerciseSummary, error) {
	return db.Select[ExerciseSummary](ctx, recentExercisesSQL, userID, limit, locale)
}

// SuggestExercises is what the exercise picker shows before typing: the
// exercises userID used most recently, or, when they have used none, the
// popular seeded exercises in the catalog's order (catalog.json "popular").
func SuggestExercises(ctx context.Context, userID int64, locale string, limit int) (ExerciseSuggestions, error) {
	recent, err := RecentExercises(ctx, userID, locale, limit)
	if err != nil || len(recent) > 0 {
		return ExerciseSuggestions{Source: ExerciseSuggestionsRecent, Exercises: recent}, err
	}

	popular, err := db.Select[ExerciseSummary](ctx, popularExercisesSQL, limit, locale)

	return ExerciseSuggestions{Source: ExerciseSuggestionsPopular, Exercises: popular}, err
}

// Scores: exact name 4, name prefix 3.5, word prefix 3, trigram 2 + the
// mean of word and whole-name similarity (under 3), description 1; an
// exercise scores its best name.
//
// Each tier only runs when the tiers above it found fewer exercises than
// the page holds, since none of its rows could rank into the page otherwise:
// a common word ("press") or a description word shared by thousands of
// exercises then costs no trigram or description matching. The input values
// are columns of a subquery the planner inlines, so each condition compares
// a column with a constant and can use the trigram indexes. The page is
// ranked and cut before its tags are read.
//
// Bindings: term, prefix pattern, word prefix pattern, infix pattern,
// whether trigrams and descriptions may match, limit, locale, user id.
const searchExercisesSQL = `
	with input as not materialized (
		select ?::text as term, ?::text as prefix, ?::text as word_prefix, ?::text as infix,
			?::boolean as can_match_fuzzy, ?::int as page_size
	),
	names as not materialized (
		select id as exercise_id, name_normalized from exercises
		union all
		select exercise_id, name_normalized from exercise_translations
	),
	prefix_matches as (
		select names.exercise_id,
			max(case
				when names.name_normalized = input.term then 4
				when names.name_normalized like input.prefix then 3.5
				else 3
			end) as score,
			bool_or(names.name_normalized = input.term) as is_exact_match
		from input, names
		where names.name_normalized like input.prefix or names.name_normalized like input.word_prefix
		group by names.exercise_id
	),
	trigram_matches as (
		select names.exercise_id,
			2 + least(0.99, max(
				word_similarity(input.term, names.name_normalized) + similarity(input.term, names.name_normalized)
			) / 2) as score,
			false as is_exact_match
		from input, names
		where input.can_match_fuzzy
			and (select count(*) from prefix_matches) < input.page_size
			and input.term <% names.name_normalized
		group by names.exercise_id
	),
	name_matches as (
		select * from prefix_matches
		union all
		select * from trigram_matches
	),
	description_matches as (
		select descriptions.exercise_id, 1 as score, false as is_exact_match
		from input, (
			select id as exercise_id, description_normalized from exercises
			union all
			select exercise_id, description_normalized from exercise_translations
		) as descriptions
		where input.can_match_fuzzy
			and (select count(distinct exercise_id) from name_matches) < input.page_size
			and descriptions.description_normalized like input.infix
	),
	ranked as (
		select exercise_id, round(max(score)::numeric, 3)::float8 as score, bool_or(is_exact_match) as is_exact_match
		from (
			select * from name_matches
			union all
			select * from description_matches
		) as matches
		group by exercise_id
	),
	page as (
		select ` + exerciseSummaryColumns + `, ranked.score, ranked.is_exact_match, usage.last_used_at
		from ranked
		` + exerciseSummaryJoins + `
		left join (` + lastUsedSQL + `) as usage on usage.exercise_id = exercises.id
		order by ranked.score desc, usage.last_used_at desc nulls last, sort_name, machine_name nulls first, exercises.id
		limit (select page_size from input)
	)
	select page.*, ` + exerciseTagsColumn + `
	from page
	order by page.score desc, page.last_used_at desc nulls last, page.sort_name, page.machine_name nulls first, page.id`

// Bindings: user id, limit, locale.
const recentExercisesSQL = `
	with recent as (` + lastUsedSQL + `
		order by last_used_at desc, exercise_id
		limit ?
	),
	page as (
		select ` + exerciseSummaryColumns + `, recent.last_used_at
		from recent
		` + exerciseSummaryJoins + `
	)
	select page.*, ` + exerciseTagsColumn + `
	from page
	order by page.last_used_at desc, page.id`

// Seeded exercises only (created_by is null): popular_rank is the catalog
// seed's. Bindings: limit, locale.
const popularExercisesSQL = `
	with popular as (
		select id as exercise_id, popular_rank
		from exercises
		where popular_rank is not null and created_by is null
		order by popular_rank, id
		limit ?
	),
	page as (
		select ` + exerciseSummaryColumns + `, popular.popular_rank
		from popular
		` + exerciseSummaryJoins + `
	)
	select page.*, ` + exerciseTagsColumn + `
	from page
	order by page.popular_rank, page.id`

// lastUsedSQL is when the bound user last used each exercise, from the
// exercise_usage view (any number of rows per use). Bindings: user id.
const lastUsedSQL = `
	select exercise_id, max(used_at) as last_used_at
	from exercise_usage
	where user_id = ?
	group by exercise_id`

// The columns of an ExerciseSummary except tags, with exerciseSummaryJoins
// on a source that has exercise_id.
const exerciseSummaryColumns = `
	exercises.id, exercises.name,
	coalesce(exercise_translation.name, exercises.name) as display_name,
	coalesce(exercise_translation.name_normalized, exercises.name_normalized) as sort_name,
	exercises.machine_id,
	coalesce(machine_translation.name, machines.name) as machine_name,
	locale.code as locale`

// Bindings: locale.
const exerciseSummaryJoins = `
	cross join (select ?::text as code) as locale
	join exercises on exercises.id = exercise_id
	left join exercise_translations as exercise_translation
		on exercise_translation.exercise_id = exercises.id and exercise_translation.locale = locale.code
	left join machines on machines.id = exercises.machine_id
	left join machine_translations as machine_translation
		on machine_translation.machine_id = machines.id and machine_translation.locale = locale.code`

// The tags of a page row, labeled in its locale.
const exerciseTagsColumn = `
	coalesce((
		select json_agg(
			json_build_object('slug', tags.slug, 'label', case when page.locale = 'lt' then tags.label_lt else tags.label_en end)
			order by tags.category, tags.slug
		)
		from exercise_tags
		join tags on tags.id = exercise_tags.tag_id
		where exercise_tags.exercise_id = page.id
	), '[]') as tags`

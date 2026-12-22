package actions

import (
	"context"
	"encoding/json"
	"math"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/pagination"
	"uuid"
)

// ExerciseLibraryPageSize is how many exercises one page of the library
// holds (E06-T07: "30 per page").
const ExerciseLibraryPageSize = 30

// ExerciseLibraryFilter narrows the exercise library. Every part is
// optional; together they all apply.
type ExerciseLibraryFilter struct {
	// Query searches the names like the exercise picker (SearchExercises);
	// shorter than catalogSearchMinQueryLength it is ignored.
	Query string
	// TagSlugs: an exercise has every one of them (AND), whatever their
	// source.
	TagSlugs  []string
	MachineID *uuid.UUID
	// IsOnlyDone keeps the exercises the user has used (exercise_usage).
	IsOnlyDone bool
}

// LibraryExercise is one exercise on its library page: its details, the
// machine when the reader created it (so may rename it), whether a session
// uses it (then it can't be deleted) and the reader's last attempt.
type LibraryExercise struct {
	Exercise ExerciseView `json:"exercise"`
	// OwnMachine is the exercise's machine when the reader created it, else
	// null.
	OwnMachine *MachineSummary `json:"ownMachine"`
	IsUsed     bool            `json:"isUsed"`
	// LastAttempt is null when the reader never did the exercise.
	LastAttempt *ExerciseAttempt `json:"lastAttempt"`
}

// ExerciseAttempt is when the reader last did an exercise (their latest
// logged set of it). E08-T03 adds what they lifted then (exercise_usage only
// has when).
type ExerciseAttempt struct {
	UsedAt time.Time `json:"usedAt"`
}

// ListLibraryExercises is one page of the exercise library for userID, in
// the locale: with a query, ranked as SearchExercises ranks (ties
// alphabetically, not by recent use, so pages stay stable); without one,
// alphabetically by display name, then machine. Pages are offsets of
// ExerciseLibraryPageSize; the paginator reads one row more to know whether
// another page follows.
func ListLibraryExercises(ctx context.Context, userID int64, locale string, filter ExerciseLibraryFilter, page pagination.Page) (*pagination.SimplePaginator[ExerciseSummary], error) {
	tagSlugs, err := json.Marshal(nonNilSlugs(filter.TagSlugs))
	if err != nil {
		return nil, err
	}
	filterBindings := []any{string(tagSlugs), filter.MachineID, filter.MachineID, filter.IsOnlyDone, userID}
	limit := page.Size + 1

	query := canonicalName(filter.Query)
	if len([]rune(query)) < catalogSearchMinQueryLength {
		bindings := append(append([]any{locale}, filterBindings...), limit, page.Offset())
		rows, err := db.Select[ExerciseSummary](ctx, libraryExercisesSQL, bindings...)
		if err != nil {
			return nil, err
		}

		return pagination.NewSimple(rows, page), nil
	}

	rows, err := db.TransactionValue(ctx, func(ctx context.Context) ([]ExerciseSummary, error) {
		search, err := prepareNameSearch(ctx, query)
		if err != nil {
			return nil, err
		}
		// The tiers after the prefix ones only run while fewer names matched
		// than the page needs (nameMatchesSQL). Filters drop matches after
		// ranking, so with any filter every tier runs.
		tierLimit := page.Offset() + limit
		if filter.isNarrowing() {
			tierLimit = math.MaxInt32
		}
		bindings := append(append(append(search.bindings(tierLimit), locale), filterBindings...), limit, page.Offset())

		return db.Select[ExerciseSummary](ctx, searchLibraryExercisesSQL, bindings...)
	})
	if err != nil {
		return nil, err
	}

	return pagination.NewSimple(rows, page), nil
}

// ListLibraryMachines is what the library's machine filter offers: every
// machine an exercise uses, by display name in the locale.
func ListLibraryMachines(ctx context.Context, locale string) ([]MachineSummary, error) {
	return db.Select[MachineSummary](ctx, `
		select machines.id, machines.name, coalesce(machine_translation.name, machines.name) as display_name
		from machines
		left join machine_translations as machine_translation
			on machine_translation.machine_id = machines.id and machine_translation.locale = ?
		where exists (select 1 from exercises where exercises.machine_id = machines.id)
		order by coalesce(machine_translation.name_normalized, machines.name_normalized), machines.id`, locale)
}

// ViewLibraryExercise reads an exercise for its library page (any exercise:
// the catalog is shared), for userID in the locale.
//
// IsUsed is whether any session has the exercise (session_exercises, logged
// sets or not): exactly what makes DeleteExercise answer ErrExerciseInUse
// (the restrict reference), so Delete is disabled up front. The page still
// handles a refused delete, for a session that adds it meanwhile.
func ViewLibraryExercise(ctx context.Context, userID int64, locale string, exerciseID uuid.UUID) (LibraryExercise, error) {
	view, err := ViewExercise(ctx, userID, locale, exerciseID)
	if err != nil {
		return LibraryExercise{}, err
	}

	usage, err := db.SelectOne[exerciseUsageSummary](ctx, `
		select
			exists (select 1 from session_exercises where exercise_id = ?) as is_used,
			(select max(used_at) from exercise_usage where exercise_id = ? and user_id = ?) as last_used_at`,
		exerciseID, exerciseID, userID)
	if err != nil {
		return LibraryExercise{}, err
	}

	page := LibraryExercise{Exercise: view, IsUsed: usage.IsUsed}
	if usage.LastUsedAt != nil {
		page.LastAttempt = &ExerciseAttempt{UsedAt: *usage.LastUsedAt}
	}
	if view.MachineID != nil {
		ownMachine, err := findOwnMachineSummary(ctx, userID, locale, *view.MachineID)
		if err != nil {
			return LibraryExercise{}, err
		}
		page.OwnMachine = ownMachine
	}

	return page, nil
}

// isNarrowing reports whether the filter drops exercises other than by the
// query.
func (f ExerciseLibraryFilter) isNarrowing() bool {
	return len(f.TagSlugs) > 0 || f.MachineID != nil || f.IsOnlyDone
}

type exerciseUsageSummary struct {
	IsUsed     bool       `json:"isUsed"`
	LastUsedAt *time.Time `json:"lastUsedAt"`
}

func findOwnMachineSummary(ctx context.Context, userID int64, locale string, machineID uuid.UUID) (*MachineSummary, error) {
	machines, err := db.Select[MachineSummary](ctx, `
		select machines.id, machines.name, coalesce(machine_translation.name, machines.name) as display_name
		from machines
		left join machine_translations as machine_translation
			on machine_translation.machine_id = machines.id and machine_translation.locale = ?
		where machines.id = ? and machines.created_by = ?`, locale, machineID, userID)
	if err != nil || len(machines) == 0 {
		return nil, err
	}

	return &machines[0], nil
}

// nonNilSlugs keeps an empty filter "[]" in JSON rather than "null".
func nonNilSlugs(slugs []string) []string {
	if slugs == nil {
		return []string{}
	}

	return slugs
}

// libraryFilterSQL keeps the exercises (of a source with exercises joined)
// the filter allows. Bindings: the tag slugs as a JSON array, the machine id
// twice, whether only done ones count, user id.
const libraryFilterSQL = `
	not exists (
		select 1
		from jsonb_array_elements_text(?::jsonb) as required_tag(slug)
		where not exists (
			select 1
			from exercise_tags
			join tags on tags.id = exercise_tags.tag_id
			where exercise_tags.exercise_id = exercises.id and tags.slug = required_tag.slug
		)
	)
	and (?::uuid is null or exercises.machine_id = ?::uuid)
	and (not ?::boolean or exists (
		select 1 from exercise_usage where exercise_usage.user_id = ? and exercise_usage.exercise_id = exercises.id
	))`

// Bindings: locale, libraryFilterSQL's, limit, offset.
const libraryExercisesSQL = `
	with page as (
		select ` + exerciseSummaryColumns + `
		from (select id as exercise_id from exercises) as everything
		` + exerciseSummaryJoins + `
		where ` + libraryFilterSQL + `
		order by sort_name, machine_name nulls first, exercises.id
		limit ? offset ?
	)
	select page.*, ` + exerciseTagsColumn + `
	from page
	order by page.sort_name, page.machine_name nulls first, page.id`

// The ranking of searchExercisesSQL with ties by name instead of recent use.
// Bindings: nameSearch.bindings, locale, libraryFilterSQL's, limit, offset.
const searchLibraryExercisesSQL = `
	with ` + nameSearchInputSQL + `,
	names as not materialized (
		select id as entry_id, name_normalized from exercises
		union all
		select exercise_id, name_normalized from exercise_translations
	),` + nameMatchesSQL + `,
	description_matches as (
		select descriptions.entry_id, 1 as score, false as is_exact_match
		from input, (
			select id as entry_id, description_normalized from exercises
			union all
			select exercise_id, description_normalized from exercise_translations
		) as descriptions
		where input.can_match_fuzzy
			and (select count(distinct entry_id) from name_matches) < input.page_size
			and descriptions.description_normalized like input.infix
	),
	ranked as (
		select entry_id as exercise_id, round(max(score)::numeric, 3)::float8 as score
		from (
			select * from name_matches
			union all
			select * from description_matches
		) as matches
		group by entry_id
	),
	page as (
		select ` + exerciseSummaryColumns + `, ranked.score
		from ranked
		` + exerciseSummaryJoins + `
		where ` + libraryFilterSQL + `
		order by ranked.score desc, sort_name, machine_name nulls first, exercises.id
		limit ? offset ?
	)
	select page.*, ` + exerciseTagsColumn + `
	from page
	order by page.score desc, page.sort_name, page.machine_name nulls first, page.id`

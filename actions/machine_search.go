package actions

import (
	"context"

	"go.laravel.com/db"
	"uuid"
)

const (
	MachineSearchDefaultLimit = 20
	// MachineSuggestionsDefaultLimit is how many machines the picker shows
	// before anything is typed.
	MachineSuggestionsDefaultLimit = 8
	// MachineListMaxLimit caps how many rows one request returns.
	MachineListMaxLimit = 50
)

// MachineSummary is a machine with its name in the reader's language.
type MachineSummary struct {
	ID uuid.UUID `json:"id"`
	// Name is the name the machine was created with.
	Name string `json:"name"`
	// DisplayName is the translation for the locale, else Name.
	DisplayName string `json:"displayName"`
}

// MachineMatch is a search result; a higher Score ranks first.
type MachineMatch struct {
	MachineSummary
	Score float64 `json:"score"`
	// IsExactMatch: a name or translation equals the query ignoring case,
	// accents and spacing, so the picker offers no "Create".
	IsExactMatch bool `json:"isExactMatch"`
}

// SearchMachines finds machines by any of their names (the one they were
// created with and every translation, so "hantel" finds "Dumbbells")
// ignoring case and accents, ranked like exercises without descriptions: an
// exact name, then a name that starts with the query, then a word of the
// name that does, then names within trigram similarity 0.3 (typos). Equal
// scores rank alphabetically by display name. A query shorter than
// catalogSearchMinQueryLength finds nothing.
func SearchMachines(ctx context.Context, locale, query string, limit int) ([]MachineMatch, error) {
	query = canonicalName(query)
	if len([]rune(query)) < catalogSearchMinQueryLength {
		return []MachineMatch{}, nil
	}

	return db.TransactionValue(ctx, func(ctx context.Context) ([]MachineMatch, error) {
		search, err := prepareNameSearch(ctx, query)
		if err != nil {
			return nil, err
		}

		return db.Select[MachineMatch](ctx, searchMachinesSQL, append(search.bindings(limit), locale)...)
	})
}

// SuggestMachines is what the machine picker shows before typing: the
// machines most exercises in the catalog use (barbell, dumbbells, cable…),
// then alphabetically.
func SuggestMachines(ctx context.Context, locale string, limit int) ([]MachineSummary, error) {
	return db.Select[MachineSummary](ctx, commonMachinesSQL, locale, limit)
}

// FindMachine reads a machine with its name for the locale.
func FindMachine(ctx context.Context, locale string, machineID uuid.UUID) (MachineSummary, error) {
	machine, err := db.SelectOne[MachineSummary](ctx, `
		select machines.id, machines.name, coalesce(machine_translation.name, machines.name) as display_name
		from machines
		left join machine_translations as machine_translation
			on machine_translation.machine_id = machines.id and machine_translation.locale = ?
		where machines.id = ?`, locale, machineID)
	if db.IsNotFound(err) {
		return MachineSummary{}, ErrMachineNotFound
	}

	return machine, err
}

// Bindings: nameSearch.bindings, locale.
const searchMachinesSQL = `
	with ` + nameSearchInputSQL + `,
	names as not materialized (
		select id as entry_id, name_normalized from machines
		union all
		select machine_id, name_normalized from machine_translations
	),` + nameMatchesSQL + `,
	ranked as (
		select entry_id as machine_id, round(max(score)::numeric, 3)::float8 as score, bool_or(is_exact_match) as is_exact_match
		from name_matches
		group by entry_id
	)
	select ` + machineSummaryColumns + `, ranked.score, ranked.is_exact_match
	from ranked
	` + machineSummaryJoins + `
	order by ranked.score desc, sort_name, machines.id
	limit (select page_size from input)`

// Bindings: locale, limit.
const commonMachinesSQL = `
	with common as (
		select machines.id as machine_id, count(exercises.id) as exercise_count
		from machines
		left join exercises on exercises.machine_id = machines.id
		group by machines.id
	)
	select ` + machineSummaryColumns + `
	from common
	` + machineSummaryJoins + `
	order by common.exercise_count desc, sort_name, machines.id
	limit ?`

// The columns of a MachineSummary (plus sort_name), with machineSummaryJoins
// on a source that has machine_id.
const machineSummaryColumns = `
	machines.id, machines.name,
	coalesce(machine_translation.name, machines.name) as display_name,
	coalesce(machine_translation.name_normalized, machines.name_normalized) as sort_name`

// Bindings: locale.
const machineSummaryJoins = `
	join machines on machines.id = machine_id
	left join machine_translations as machine_translation
		on machine_translation.machine_id = machines.id and machine_translation.locale = ?`

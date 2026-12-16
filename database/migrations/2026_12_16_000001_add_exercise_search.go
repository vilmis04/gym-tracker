package migrations

import "context"

// Exercise search (actions.SearchExercises) matches names through the trigram
// indexes of the catalog migration, and descriptions through a normalized
// copy like name_normalized. It is stored, not an expression index, because
// a common word matches thousands of descriptions and each match is checked
// again on the row: unaccenting every one of them took longer than the
// whole search may.
//
// exercise_usage is when a user used an exercise, for "recently used" and
// for ranking ties. Logged sets arrive with E08-T01, which replaces this
// empty view with one over session_exercises and session_sets; until then
// nobody has used anything, and the queries reading it need no other branch.
func addExerciseSearch(ctx context.Context) error {
	return execAll(ctx, []string{
		"alter table exercises add column if not exists description_normalized text generated always as (" + normalizedDescription + ") stored",
		"alter table exercise_translations add column if not exists description_normalized text generated always as (" + normalizedDescription + ") stored",
		"create index if not exists exercises_description_search_index on exercises using gin (description_normalized gin_trgm_ops)",
		"create index if not exists exercise_translations_description_search_index on exercise_translations using gin (description_normalized gin_trgm_ops)",
		// Guarded rather than "create or replace", so running this again never
		// puts the empty view back over E08's.
		`do $$
		begin
			if to_regclass('exercise_usage') is null then
				create view exercise_usage as
					select null::bigint as user_id, null::uuid as exercise_id, null::timestamp as used_at
					where false;
			end if;
		end
		$$`,
	})
}

const normalizedDescription = "lower(f_unaccent(btrim(description)))"

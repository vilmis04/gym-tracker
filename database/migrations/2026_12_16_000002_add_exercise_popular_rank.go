package migrations

import "context"

// popular_rank orders the seeded exercises the picker suggests to users who
// haven't logged any yet (actions.SuggestExercises). The catalog seeder sets it
// from catalog.json's "popular" list; every other row keeps null. A partial
// index, since only a dozen rows have a rank.
func addExercisePopularRank(ctx context.Context) error {
	return execAll(ctx, []string{
		"alter table exercises add column if not exists popular_rank smallint",
		"create index if not exists exercises_popular_rank_index on exercises (popular_rank) where popular_rank is not null",
	})
}

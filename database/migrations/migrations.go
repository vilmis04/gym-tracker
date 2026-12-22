package migrations

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

var All = []db.Migration{
	{Name: "0001_01_01_000000_create_users_table", Run: createUsersTable},
	{Name: "0001_01_01_000001_create_sessions_table", Run: createSessionsTable},
	{Name: "0001_01_01_000002_create_cache_table", Run: createCacheTable},
	{Name: "0001_01_01_000003_create_jobs_table", Run: createJobsTable},
	{Name: "2026_12_14_000000_create_buddy_connections_table", Run: createBuddyConnectionsTable},
	{Name: "2026_12_14_000001_add_user_search", Run: addUserSearch},
	{Name: "2026_12_16_000000_create_catalog_tables", Run: createCatalogTables},
	{Name: "2026_12_16_000001_add_exercise_search", Run: addExerciseSearch},
	{Name: "2026_12_16_000002_add_exercise_popular_rank", Run: addExercisePopularRank},
	{Name: "2026_12_18_000000_create_gym_sessions_tables", Run: createGymSessionsTables},
	{Name: "2026_12_18_000001_add_session_edit_lock", Run: addSessionEditLock},
	{Name: "2026_12_18_000002_create_session_logging_tables", Run: createSessionLoggingTables},
	{Name: "2026_12_18_000003_add_session_sets_exercise_id", Run: addSessionSetsExerciseID},
	{Name: "2026_12_18_000004_add_estimated_one_rep_max", Run: addEstimatedOneRepMax},
	{Name: "2026_12_18_000005_allow_account_deletion", Run: allowAccountDeletion},
	{Name: "2026_12_18_000006_add_install_hint_shown_at", Run: addInstallHintShownAt},
}

func createTableIfMissing(ctx context.Context, name string, define func(*schema.Blueprint)) error {
	exists, err := schema.HasTable(ctx, name)
	if err != nil || exists {
		return err
	}

	return schema.Create(ctx, name, define)
}

func execAll(ctx context.Context, statements []string) error {
	for _, statement := range statements {
		if _, err := db.Exec(ctx, statement); err != nil {
			return err
		}
	}

	return nil
}

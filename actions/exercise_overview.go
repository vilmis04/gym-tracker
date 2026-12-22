package actions

import (
	"context"
	"time"

	"go.laravel.com/db"
)

// ExerciseOverview is an exercise on the progress overview (E09-T05): how the
// user's last sessions with it went.
type ExerciseOverview struct {
	ExerciseSummary
	LastDoneAt time.Time `json:"lastDoneAt"`
	// IsBodyweight: every set of the whole history was at 0 kg, so progress
	// is in reps (as the exercise's progress page decides).
	IsBodyweight bool `json:"isBodyweight"`
	// RecentTopSets are the top sets of the last RecentSessionCount sessions,
	// oldest first.
	RecentTopSets db.JSON[[]MetricSet] `json:"recentTopSets"`
}

// RecentSessionCount is how many sessions an exercise's sparkline and trend
// cover.
const RecentSessionCount = 8

// ListExerciseOverviews is every exercise ListLoggedExercises lists for
// userID, in its order (the last done first), with the recent top sets.
func ListExerciseOverviews(ctx context.Context, userID int64, locale string) ([]ExerciseOverview, error) {
	return db.Select[ExerciseOverview](ctx, ExerciseOverviewsSQL, userID, RecentSessionCount, locale)
}

// ExerciseOverviewsSQL is ListExerciseOverviews' query. Bindings: the user,
// how many sessions, the locale. Exported only for the load test's EXPLAIN
// (TestProgressIsFastWithTwoYearsOfData).
var ExerciseOverviewsSQL = buildSessionMetricsSQL("logged.user_id = ?", "session.status <> 'cancelled'") + `,
	ranked as (
		select exercise_id, session_date, is_bodyweight, top_set_weight_kg, top_set_reps, attempt_number,
			count(*) over (partition by exercise_id) - attempt_number as later_count
		from session_metrics
	),
	recent as (
		select exercise_id, max(session_date) as last_done_at, bool_and(is_bodyweight) as is_bodyweight,
			json_agg(json_build_object('weightKg', top_set_weight_kg, 'reps', top_set_reps) order by attempt_number)
				filter (where later_count < ?) as recent_top_sets
		from ranked
		group by exercise_id
	),
	page as (
		select ` + exerciseSummaryColumns + `, last_done_at, is_bodyweight, recent_top_sets
		from recent
		` + exerciseSummaryJoins + `
	)
	select page.*, ` + exerciseTagsColumn + `
	from page
	order by last_done_at desc, sort_name, id`

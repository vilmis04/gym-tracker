package actions

import (
	"context"
	"time"

	"go.laravel.com/db"
	"uuid"
)

// ProgressPeriod narrows a progress read to sessions dated From or later and
// before To; nil leaves that end open. The caller turns the reader's days
// into instants (their time zone).
type ProgressPeriod struct {
	From *time.Time
	To   *time.Time
}

// ViewExerciseProgress reads how userID did at an exercise in each of their
// sessions in the period, oldest first, for readerID: their own sessions, or
// someone else's only where both are accepted participants (D8). Whoever
// shares none, like an unknown user or exercise, answers an empty list, which
// tells nothing about what they did elsewhere.
//
// Records compare a session with all of userID's earlier ones, also those
// before the period or not shared with the reader: a record is the same
// wherever it shows, and the session page already marks it for every member.
// Cancelled sessions don't count.
func ViewExerciseProgress(ctx context.Context, readerID, userID int64, exerciseID uuid.UUID, period ProgressPeriod) ([]ExerciseAttempt, error) {
	rows, err := db.Select[sessionMetricsRow](ctx, ExerciseProgressSQL,
		userID, exerciseID, readerID, period.From, period.From, period.To, period.To, readerID, userID, userID)
	if err != nil {
		return nil, err
	}
	attempts := make([]ExerciseAttempt, 0, len(rows))
	for _, row := range rows {
		attempts = append(attempts, row.toAttempt())
	}

	return attempts, nil
}

// ListLoggedExercises is every exercise userID has logged sets of, in the
// locale, the last done first: exactly those ViewExerciseProgress answers
// sessions of when they ask for their own, so ones only in cancelled sessions
// are left out.
func ListLoggedExercises(ctx context.Context, userID int64, locale string) ([]ExerciseSummary, error) {
	return db.Select[ExerciseSummary](ctx, loggedExercisesSQL, userID, locale)
}

// ExerciseProgressSQL is ViewExerciseProgress' query, through the (user_id,
// exercise_id, session_id) index of session_sets. Bindings: the user, the
// exercise, the reader, the period's start twice and end twice, the reader,
// the user twice. Exported only for the load test's EXPLAIN
// (TestProgressIsFastWithTwoYearsOfData).
var ExerciseProgressSQL = buildSessionMetricsSQL(
	"logged.user_id = ? and logged.exercise_id = ?",
	"session.status <> 'cancelled'",
) + `
	select session_metrics.*, reader.can_open_session
	from session_metrics
	cross join lateral (select is_session_member(session_id, ?) as can_open_session) as reader
	where (?::timestamp is null or session_date >= ?::timestamp)
		and (?::timestamp is null or session_date < ?::timestamp)
		and (?::bigint = ?::bigint or (reader.can_open_session and is_session_member(session_id, ?)))
	order by attempt_number`

// Bindings: user id, locale.
const loggedExercisesSQL = `
	with page as (
		select ` + exerciseSummaryColumns + `, last_done_at
		from (
			select logged.exercise_id, max(coalesce(session.started_at, session.scheduled_at)) as last_done_at
			from session_sets as logged
			join gym_sessions as session on session.id = logged.session_id
			where logged.user_id = ? and session.status <> 'cancelled'
			group by logged.exercise_id
		) as done
		` + exerciseSummaryJoins + `
	)
	select page.*, ` + exerciseTagsColumn + `
	from page
	order by last_done_at desc, sort_name, id`

package actions

import (
	"context"

	"go.laravel.com/date"
	"go.laravel.com/db"
)

// SuccessMetrics are the success metrics of docs/product/vision.md that the
// app's own data can answer (E10-T07), as totals over everyone: no name, id
// or anything else about a person. That document says how the others
// are measured.
type SuccessMetrics struct {
	// Weeks are the last weeks, from Monday in UTC, this one last.
	Weeks   []TrainingWeek
	Prefill PrefillUse
}

// TrainingWeek counts the people with a logged set in one week.
type TrainingWeek struct {
	FirstDay    date.Date
	LoggerCount int
	// SharedLoggerCount is those of them with a set in a session that someone
	// else had joined.
	SharedLoggerCount int
}

// PrefillUse is how the pre-filled last attempts fared, in exercises: one per
// session, exercise and person with a logged set.
type PrefillUse struct {
	ExerciseCount int
	// PrefilledCount is those the person had done before.
	PrefilledCount int
	// UsedCount is those of them with a set saved exactly as it was
	// pre-filled. One used with a changed weight can't be told from one typed
	// by hand, so the real use is higher.
	UsedCount int
}

// ViewSuccessMetrics reads the metrics of the last weekCount weeks. Sessions
// that were cancelled don't count. What a deleted account logged is gone, so
// the numbers of a past week can go down.
func ViewSuccessMetrics(ctx context.Context, weekCount int) (SuccessMetrics, error) {
	return db.TransactionValue(ctx, func(ctx context.Context) (SuccessMetrics, error) {
		if _, err := db.Exec(ctx, "set transaction read only"); err != nil {
			return SuccessMetrics{}, err
		}

		thisWeek := mondayOf(date.Of(utcNow(ctx)))
		firstWeek := thisWeek.AddDays(-7 * (weekCount - 1))
		weeks, err := db.Select[TrainingWeek](ctx, trainingWeeksSQL, firstWeek, thisWeek)
		if err != nil {
			return SuccessMetrics{}, err
		}
		prefill, err := db.Select[PrefillUse](ctx, prefillUseSQL, firstWeek)
		if err != nil {
			return SuccessMetrics{}, err
		}

		return SuccessMetrics{Weeks: weeks, Prefill: prefill[0]}, nil
	})
}

// Bindings: the first and the last week's Monday.
const trainingWeeksSQL = `
	select week.first_day::date as first_day,
		count(distinct logged.user_id) as logger_count,
		count(distinct logged.user_id) filter (where logged.is_shared) as shared_logger_count
	from generate_series(?::date, ?::date, interval '7 days') as week (first_day)
	left join lateral (
		select session_set.user_id,
			session.deleted_participant_count > 0 or exists (
				select 1 from session_participants as other
				where other.session_id = session.id and other.user_id <> session_set.user_id
					and other.invite_status = 'accepted'
			) as is_shared
		from session_sets as session_set
		join gym_sessions as session on session.id = session_set.session_id
		where session.status <> 'cancelled'
			and session_set.created_at >= week.first_day and session_set.created_at < week.first_day + interval '7 days'
	) as logged on true
	group by week.first_day
	order by week.first_day`

// The last attempt as the page showed it then (D6): of the latest session
// before this one. Binding: the first week's Monday.
const prefillUseSQL = `
	select count(*) as exercise_count,
		count(previous.session_id) as prefilled_count,
		count(*) filter (where exists (
			select 1 from session_sets as current_set
			join session_sets as previous_set using (user_id, exercise_id, set_number, weight_kg, reps)
			where current_set.user_id = logged.user_id and current_set.exercise_id = logged.exercise_id
				and current_set.session_id = logged.session_id and previous_set.session_id = previous.session_id
		)) as used_count
	from (
		select distinct session_set.user_id, session_set.exercise_id, session.id as session_id,
			coalesce(session.started_at, session.scheduled_at) as session_date
		from session_sets as session_set
		join gym_sessions as session on session.id = session_set.session_id
		where session_set.created_at >= ?::date and session.status <> 'cancelled'
	) as logged
	left join lateral (
		select session.id as session_id
		from gym_sessions as session
		where session.id in (
				select earlier.session_id from session_sets as earlier
				where earlier.user_id = logged.user_id and earlier.exercise_id = logged.exercise_id
			)
			and session.status <> 'cancelled'
			and (coalesce(session.started_at, session.scheduled_at), session.id) < (logged.session_date, logged.session_id)
		order by coalesce(session.started_at, session.scheduled_at) desc, session.id desc
		limit 1
	) as previous on true`

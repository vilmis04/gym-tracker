package actions

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/numeric"
	"uuid"
)

// Personal records (E08-T08) use the metric definitions of E09-T01, built
// early: the estimated one-rep max is SQL's estimated_one_rep_max and
// resources/js/lib/metrics' estimateOneRepMax, checked against the same
// cases (tests/fixtures/metrics/personal-records.json). The server answers
// each participant's best before the session; the page decides which of the
// session's sets beat it, so a set shows its chip while it is still saving
// and loses it as soon as it is edited down.

// PersonalBest is what a user lifted best at an exercise in their sessions
// before the one being read: those that started (else were scheduled)
// earlier, not cancelled. Sessions on the same date are ordered by id.
type PersonalBest struct {
	UserID string `json:"userId"`
	// HeaviestWeightKg is the heaviest weight at one rep or more ("62.50");
	// "0.00" when they only did it with their bodyweight.
	HeaviestWeightKg numeric.Decimal `json:"heaviestWeightKg"`
	// BestEstimatedOneRepMaxKg is the best estimated one-rep max of a
	// weighted set; nil when every set had over 12 reps or no weight.
	BestEstimatedOneRepMaxKg *numeric.Decimal `json:"bestEstimatedOneRepMaxKg"`
	// MostBodyweightReps is the most reps of a set at 0 kg; nil without one.
	MostBodyweightReps *int `json:"mostBodyweightReps"`
}

// PreviousBestsSQL is findPreviousBests' query: for every (session
// exercise, user) pair, the user's sets of that exercise summed up per
// session (a lateral, so each pair reads the (user_id, exercise_id,
// session_id) index of the last attempt rather than all sets), then the
// sessions before this one kept, joined once for all pairs, and summed up
// again. Bindings: the session id three times. Exported only for the load
// test's EXPLAIN (TestLastAttemptsAreFastWithTwoYearsOfData).
const PreviousBestsSQL = `
	with current_session as (
		select id, coalesce(started_at, scheduled_at) as session_date
		from gym_sessions where id = ?
	),
	lifters as (
		select user_id from session_participants where session_id = ? and invite_status = 'accepted'
	),
	per_session as (
		select session_exercise.id as session_exercise_id, lifters.user_id, grouped.*
		from session_exercises as session_exercise
		cross join lifters
		cross join lateral (
			select earlier.session_id,
				max(earlier.weight_kg) as heaviest_weight_kg,
				max(estimated_one_rep_max(earlier.weight_kg, earlier.reps)) filter (where earlier.weight_kg > 0)
					as best_estimated_one_rep_max_kg,
				max(earlier.reps) filter (where earlier.weight_kg = 0) as most_bodyweight_reps
			from session_sets as earlier
			where earlier.user_id = lifters.user_id and earlier.exercise_id = session_exercise.exercise_id
			group by earlier.session_id
		) as grouped
		where session_exercise.session_id = ?
	)
	select per_session.session_exercise_id, per_session.user_id,
		max(per_session.heaviest_weight_kg) as heaviest_weight_kg,
		max(per_session.best_estimated_one_rep_max_kg) as best_estimated_one_rep_max_kg,
		max(per_session.most_bodyweight_reps) as most_bodyweight_reps
	from per_session
	join gym_sessions as earlier_session on earlier_session.id = per_session.session_id
	cross join current_session
	where earlier_session.status <> 'cancelled'
		and (coalesce(earlier_session.started_at, earlier_session.scheduled_at), earlier_session.id)
			< (current_session.session_date, current_session.id)
	group by per_session.session_exercise_id, per_session.user_id
	order by per_session.session_exercise_id, per_session.user_id`

type personalBestRow struct {
	SessionExerciseID        uuid.UUID
	UserID                   int64
	HeaviestWeightKg         numeric.Decimal
	BestEstimatedOneRepMaxKg *numeric.Decimal
	MostBodyweightReps       *int
}

// findPreviousBests reads, in one query, the best of each accepted
// participant of the session at each of its exercises before it, by session
// exercise. Someone who left keeps their sets in the session, but what they
// did elsewhere is no longer the others' to see. A user who never did the
// exercise before has no entry: their first time is never a record. It
// checks no access.
func findPreviousBests(ctx context.Context, sessionID uuid.UUID) (map[uuid.UUID][]PersonalBest, error) {
	rows, err := db.Select[personalBestRow](ctx, PreviousBestsSQL, sessionID, sessionID, sessionID)
	if err != nil {
		return nil, err
	}
	bests := map[uuid.UUID][]PersonalBest{}
	for _, row := range rows {
		bests[row.SessionExerciseID] = append(bests[row.SessionExerciseID], PersonalBest{
			UserID:                   formatID(row.UserID),
			HeaviestWeightKg:         row.HeaviestWeightKg,
			BestEstimatedOneRepMaxKg: row.BestEstimatedOneRepMaxKg,
			MostBodyweightReps:       row.MostBodyweightReps,
		})
	}

	return bests, nil
}

// previousBestsOf answers a session exercise's bests, an empty list (not
// null) when nobody did it before.
func previousBestsOf(bests map[uuid.UUID][]PersonalBest, sessionExerciseID uuid.UUID) []PersonalBest {
	if found, isKnown := bests[sessionExerciseID]; isKnown {
		return found
	}

	return []PersonalBest{}
}

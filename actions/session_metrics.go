package actions

import (
	"time"

	"go.laravel.com/db"
	"go.laravel.com/numeric"
	"uuid"
)

// The session metrics of the metrics library (E09-T01): what a user did at an
// exercise in one session, in numbers. resources/js/lib/metrics defines the
// same in TypeScript (summarizeSets, findSessionRecords); both run against
// tests/fixtures/metrics. They live in one query (buildSessionMetricsSQL)
// that every progress read is built on, not in database functions: like the
// app's other reads, a query and the access rule it needs stay together here,
// and only a formula used inside several queries (estimated_one_rep_max) is
// a function.

// MetricSet is a set as the metrics read it.
type MetricSet struct {
	// WeightKg encodes as a string such as "62.50".
	WeightKg numeric.Decimal `json:"weightKg"`
	Reps     int             `json:"reps"`
}

// SessionMetrics are the metrics of a user's sets of one exercise in one
// session.
type SessionMetrics struct {
	SetCount  int `json:"setCount"`
	TotalReps int `json:"totalReps"`
	// MaxReps is the most reps of any of the sets, whatever its weight.
	MaxReps int `json:"maxReps"`
	// VolumeKg is the sum of weight × reps, so sets at 0 kg add nothing.
	VolumeKg numeric.Decimal `json:"volumeKg"`
	// TopSet is the heaviest set; of equally heavy ones, the one with most
	// reps.
	TopSet MetricSet `json:"topSet"`
	// BestEstimatedOneRepMaxKg is the best estimate of a weighted set; nil
	// when every set had over 12 reps or no weight.
	BestEstimatedOneRepMaxKg *numeric.Decimal `json:"bestEstimatedOneRepMaxKg"`
	// IsBodyweight: every set was at 0 kg, so only the reps say anything.
	IsBodyweight bool `json:"isBodyweight"`
}

// PersonalRecordKind is which of the earlier sessions' bests a session beat,
// as PersonalRecordKind in TypeScript.
type PersonalRecordKind string

const (
	WeightRecord             PersonalRecordKind = "weight"
	EstimatedOneRepMaxRecord PersonalRecordKind = "estimated_one_rep_max"
	// RepsRecord is the most reps of a set at 0 kg.
	RepsRecord PersonalRecordKind = "reps"
)

// ExerciseAttempt is what a user did at an exercise in one session.
type ExerciseAttempt struct {
	SessionID uuid.UUID `json:"sessionId"`
	// SessionDate is when the session started, else when it was scheduled
	// (UTC).
	SessionDate time.Time `json:"sessionDate"`
	// Sets are in the order they were logged.
	Sets []MetricSet `json:"sets"`
	SessionMetrics
	// Records are the bests of all the user's earlier sessions that this one
	// beat: at least one exactly when one of its sets shows a PR chip on the
	// session page (E08-T08). Empty for the first time.
	Records []PersonalRecordKind `json:"records"`
	// CanOpenSession tells whether the reader may open the session (they are
	// an accepted participant): sets of a session someone left stay in their
	// history (Q4), but the session itself answers them 404.
	CanOpenSession bool `json:"canOpenSession"`
}

// buildSessionMetricsSQL starts a query with session_metrics: one row per
// exercise and session of the sets that setsFilter keeps (over
// session_sets as logged; it must keep a single user's, with every session
// of the exercises it keeps, or the records are wrong), in the sessions that
// sessionsFilter keeps (over gym_sessions as session). Filter by date or
// access only after it, on session_metrics: a session is compared with all
// earlier ones, by (coalesce(started_at, scheduled_at), id) as PreviousBestsSQL
// orders them.
//
// attempt_number counts the exercise's sessions from the first (1), so the
// attempt before a session is the one numbered one less.
func buildSessionMetricsSQL(setsFilter, sessionsFilter string) string {
	return `
	with logged_sessions as (
		select logged.exercise_id, logged.session_id,
			json_agg(json_build_object('weightKg', logged.weight_kg, 'reps', logged.reps) order by logged.set_number) as sets,
			count(*) as set_count,
			sum(logged.reps) as total_reps,
			max(logged.reps) as max_reps,
			sum(logged.weight_kg * logged.reps) as volume_kg,
			-- Arrays compare by their first element, then the next: the
			-- heaviest set, then the one with most reps.
			max(array[logged.weight_kg, logged.reps]) as top_set,
			max(estimated_one_rep_max(logged.weight_kg, logged.reps)) filter (where logged.weight_kg > 0)
				as best_estimated_one_rep_max_kg,
			max(logged.reps) filter (where logged.weight_kg = 0) as most_bodyweight_reps
		from session_sets as logged
		where ` + setsFilter + `
		group by logged.exercise_id, logged.session_id
	),
	session_metrics as (
		select logged_sessions.exercise_id, logged_sessions.session_id,
			coalesce(session.started_at, session.scheduled_at) as session_date,
			sets, set_count, total_reps, max_reps, volume_kg,
			top_set[1] as top_set_weight_kg, top_set[2]::integer as top_set_reps,
			best_estimated_one_rep_max_kg,
			top_set[1] = 0 as is_bodyweight,
			row_number() over by_date as attempt_number,
			-- Null, so no record, without an earlier value to beat.
			coalesce(top_set[1] > max(top_set[1]) over earlier, false) as is_weight_record,
			coalesce(best_estimated_one_rep_max_kg > max(best_estimated_one_rep_max_kg) over earlier, false)
				as is_estimated_one_rep_max_record,
			coalesce(most_bodyweight_reps > max(most_bodyweight_reps) over earlier, false) as is_reps_record
		from logged_sessions
		join gym_sessions as session on session.id = logged_sessions.session_id
		where ` + sessionsFilter + `
		window
			by_date as (
				partition by logged_sessions.exercise_id
				order by coalesce(session.started_at, session.scheduled_at), session.id
			),
			earlier as (by_date rows between unbounded preceding and 1 preceding)
	)`
}

// hasRecordSQL keeps the rows of session_metrics with a personal record,
// which RecordCount counts.
const hasRecordSQL = "(is_weight_record or is_estimated_one_rep_max_record or is_reps_record)"

// sessionMetricsRow is a row of session_metrics, with whether the reader may
// open its session.
type sessionMetricsRow struct {
	ExerciseID                 uuid.UUID
	SessionID                  uuid.UUID
	SessionDate                time.Time
	Sets                       db.JSON[[]MetricSet]
	SetCount                   int
	TotalReps                  int
	MaxReps                    int
	VolumeKg                   numeric.Decimal
	TopSetWeightKg             numeric.Decimal
	TopSetReps                 int
	BestEstimatedOneRepMaxKg   *numeric.Decimal
	IsBodyweight               bool
	AttemptNumber              int
	IsWeightRecord             bool
	IsEstimatedOneRepMaxRecord bool
	IsRepsRecord               bool
	CanOpenSession             bool
}

func (row sessionMetricsRow) toAttempt() ExerciseAttempt {
	return ExerciseAttempt{
		SessionID:   row.SessionID,
		SessionDate: row.SessionDate,
		Sets:        row.Sets.V,
		SessionMetrics: SessionMetrics{
			SetCount:                 row.SetCount,
			TotalReps:                row.TotalReps,
			MaxReps:                  row.MaxReps,
			VolumeKg:                 row.VolumeKg,
			TopSet:                   MetricSet{WeightKg: row.TopSetWeightKg, Reps: row.TopSetReps},
			BestEstimatedOneRepMaxKg: row.BestEstimatedOneRepMaxKg,
			IsBodyweight:             row.IsBodyweight,
		},
		Records:        row.recordKinds(),
		CanOpenSession: row.CanOpenSession,
	}
}

// recordKinds lists the records in the order findSessionRecords does.
func (row sessionMetricsRow) recordKinds() []PersonalRecordKind {
	records := []PersonalRecordKind{}
	if row.IsWeightRecord {
		records = append(records, WeightRecord)
	}
	if row.IsEstimatedOneRepMaxRecord {
		records = append(records, EstimatedOneRepMaxRecord)
	}
	if row.IsRepsRecord {
		records = append(records, RepsRecord)
	}

	return records
}

package actions

import (
	"context"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/numeric"
	"go.laravel.com/task"
	"uuid"

	"app/models"
)

// SessionSummary is what one participant did in a session (E09-T01), in the
// session's order; exercises they logged no set of are left out.
type SessionSummary struct {
	UserID string `json:"userId"`
	// StartedAt and CompletedAt are the session's (UTC), whose difference is
	// its duration (useSessionDuration formats it); nil until then.
	StartedAt   *time.Time               `json:"startedAt"`
	CompletedAt *time.Time               `json:"completedAt"`
	Totals      SessionTotals            `json:"totals"`
	Exercises   []SessionSummaryExercise `json:"exercises"`
}

// SessionTotals sum up the exercises of a summary.
type SessionTotals struct {
	ExerciseCount int             `json:"exerciseCount"`
	SetCount      int             `json:"setCount"`
	TotalReps     int             `json:"totalReps"`
	VolumeKg      numeric.Decimal `json:"volumeKg"`
	// RecordCount is how many of the exercises have a record; an exercise
	// that beat several bests counts once.
	RecordCount int `json:"recordCount"`
}

// SessionSummaryExercise is an exercise of a summary with the participant's
// note and how it compares with their attempt before it.
type SessionSummaryExercise struct {
	SessionExerciseID uuid.UUID       `json:"sessionExerciseId"`
	Exercise          ExerciseSummary `json:"exercise"`
	ExerciseAttempt
	Note *string `json:"note"`
	// PreviousAttempt is their latest earlier session with the exercise;
	// nil for the first time, and then so is Change.
	PreviousAttempt *ExerciseAttempt `json:"previousAttempt"`
	Change          *MetricsChange   `json:"change"`
}

// MetricsChange is how much each metric went up (or, negative, down) from
// one attempt to the next.
type MetricsChange struct {
	TopSetWeightKg numeric.Decimal `json:"topSetWeightKg"`
	TopSetReps     int             `json:"topSetReps"`
	// BestEstimatedOneRepMaxKg is nil when either attempt has none.
	BestEstimatedOneRepMaxKg *numeric.Decimal `json:"bestEstimatedOneRepMaxKg"`
	VolumeKg                 numeric.Decimal  `json:"volumeKg"`
	TotalReps                int              `json:"totalReps"`
	MaxReps                  int              `json:"maxReps"`
}

// ViewSessionSummary sums up what userID did in a session, for readerID,
// exercise names in the locale. Only the session's accepted participants read
// it, about one of them (D8): an invitee gets ErrNotSessionMember, anyone
// else ErrSessionNotFound; about someone who isn't one (any more: Q4)
// ErrParticipantNotFound.
//
// The previous attempt is the latest session before this one, by the order
// records use, so the summary of an old session doesn't compare it with what
// came after. While the session is the latest it is the last attempt of D6.
// It may be a session the reader wasn't in, as the session page's last
// attempts may (E08-T03); CanOpenSession says so.
//
// A cancelled session's own summary reads like its page: its sets are there
// and compared with what came before, though they count nowhere else.
func ViewSessionSummary(ctx context.Context, readerID, userID int64, sessionID uuid.UUID, locale string) (SessionSummary, error) {
	if err := ensureSessionReader(ctx, readerID, sessionID); err != nil {
		return SessionSummary{}, err
	}
	isMember, err := IsSessionMember(ctx, userID, sessionID)
	if err != nil {
		return SessionSummary{}, err
	}
	if !isMember {
		return SessionSummary{}, ErrParticipantNotFound
	}

	var (
		session   models.GymSession
		metrics   []sessionMetricsRow
		exercises []summarizedExercise
		summaries []sessionExerciseSummary
	)
	err = task.Run(ctx,
		func(ctx context.Context) (err error) {
			session, err = db.SelectOne[models.GymSession](ctx, "select * from gym_sessions where id = ?", sessionID)
			return err
		},
		func(ctx context.Context) (err error) {
			metrics, err = db.Select[sessionMetricsRow](ctx, SessionSummarySQL,
				userID, sessionID, sessionID, readerID, sessionID, sessionID)
			return err
		},
		func(ctx context.Context) (err error) {
			exercises, err = db.Select[summarizedExercise](ctx, `
				select session_exercise.id, session_exercise.exercise_id, noted.note
				from session_exercises as session_exercise
				left join session_exercise_notes as noted
					on noted.session_exercise_id = session_exercise.id and noted.user_id = ?
				where session_exercise.session_id = ?
				order by session_exercise.position`, userID, sessionID)
			return err
		},
		func(ctx context.Context) (err error) {
			summaries, err = db.Select[sessionExerciseSummary](ctx, sessionExerciseSummariesSQL, locale, sessionID)
			return err
		},
	)
	if err != nil {
		return SessionSummary{}, err
	}

	attempts := make(map[uuid.UUID]ExerciseAttempt, len(exercises))
	previousAttempts := make(map[uuid.UUID]ExerciseAttempt, len(exercises))
	for _, row := range metrics {
		if row.SessionID == sessionID {
			attempts[row.ExerciseID] = row.toAttempt()
		} else {
			previousAttempts[row.ExerciseID] = row.toAttempt()
		}
	}
	summaryByID := make(map[uuid.UUID]ExerciseSummary, len(summaries))
	for _, summary := range summaries {
		summaryByID[summary.SessionExerciseID] = summary.ExerciseSummary
	}

	summary := SessionSummary{
		UserID:      formatID(userID),
		StartedAt:   session.StartedAt,
		CompletedAt: session.CompletedAt,
		Totals:      SessionTotals{VolumeKg: numeric.New(0, 2)},
		Exercises:   []SessionSummaryExercise{},
	}
	for _, exercise := range exercises {
		attempt, hasSets := attempts[exercise.ExerciseID]
		// Added between the reads: the next one shows it.
		exerciseSummary, isKnown := summaryByID[exercise.ID]
		if !hasSets || !isKnown {
			continue
		}
		summarized := SessionSummaryExercise{
			SessionExerciseID: exercise.ID,
			Exercise:          exerciseSummary,
			ExerciseAttempt:   attempt,
			Note:              exercise.Note,
		}
		if previous, hasPrevious := previousAttempts[exercise.ExerciseID]; hasPrevious {
			change := compareMetrics(previous.SessionMetrics, attempt.SessionMetrics)
			summarized.PreviousAttempt = &previous
			summarized.Change = &change
		}
		summary.Exercises = append(summary.Exercises, summarized)
		summary.Totals.add(attempt)
	}

	return summary, nil
}

// SessionSummarySQL is ViewSessionSummary's query of the metrics: those of
// the session and of each exercise's attempt before it. Bindings: the user,
// the session twice, the reader, the session twice. Exported only for the
// load test's EXPLAIN (TestProgressIsFastWithTwoYearsOfData).
var SessionSummarySQL = buildSessionMetricsSQL(
	"logged.user_id = ? and logged.exercise_id in (select exercise_id from session_exercises where session_id = ?)",
	"(session.status <> 'cancelled' or session.id = ?)",
) + `
	select session_metrics.*, is_session_member(session_id, ?) as can_open_session
	from session_metrics
	where session_id = ? or (exercise_id, attempt_number) in (
		select exercise_id, attempt_number - 1 from session_metrics where session_id = ?
	)`

// summarizedExercise is an exercise of the session with the participant's
// note on it.
type summarizedExercise struct {
	ID         uuid.UUID
	ExerciseID uuid.UUID
	Note       *string
}

func (totals *SessionTotals) add(attempt ExerciseAttempt) {
	totals.ExerciseCount++
	totals.SetCount += attempt.SetCount
	totals.TotalReps += attempt.TotalReps
	totals.VolumeKg = totals.VolumeKg.Add(attempt.VolumeKg)
	if len(attempt.Records) > 0 {
		totals.RecordCount++
	}
}

func compareMetrics(previous, current SessionMetrics) MetricsChange {
	change := MetricsChange{
		TopSetWeightKg: current.TopSet.WeightKg.Sub(previous.TopSet.WeightKg),
		TopSetReps:     current.TopSet.Reps - previous.TopSet.Reps,
		VolumeKg:       current.VolumeKg.Sub(previous.VolumeKg),
		TotalReps:      current.TotalReps - previous.TotalReps,
		MaxReps:        current.MaxReps - previous.MaxReps,
	}
	if current.BestEstimatedOneRepMaxKg != nil && previous.BestEstimatedOneRepMaxKg != nil {
		estimatedChange := current.BestEstimatedOneRepMaxKg.Sub(*previous.BestEstimatedOneRepMaxKg)
		change.BestEstimatedOneRepMaxKg = &estimatedChange
	}

	return change
}

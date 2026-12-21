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

// SessionLogEntry is an exercise of a session as its page shows it (E08-T02):
// the catalog entry in the reader's language and what the members logged in
// it. User ids are decimal strings, like the page's participants.
type SessionLogEntry struct {
	ID       uuid.UUID       `json:"id"`
	Position int             `json:"position"`
	Exercise ExerciseSummary `json:"exercise"`
	// AddedBy is nil once that user is gone.
	AddedBy *string `json:"addedBy"`
	// HasFormerParticipantData: someone who left or was removed logged in
	// it, so it can't be removed (ErrFormerParticipantSets).
	HasFormerParticipantData bool             `json:"hasFormerParticipantData"`
	Sets                     []SessionLogSet  `json:"sets"`
	Notes                    []SessionLogNote `json:"notes"`
}

// SessionLogSet is a member's set, by participant, then set number.
type SessionLogSet struct {
	ID        uuid.UUID `json:"id"`
	UserID    string    `json:"userId"`
	SetNumber int       `json:"setNumber"`
	// WeightKg encodes as a string such as "62.50".
	WeightKg   numeric.Decimal `json:"weightKg"`
	Reps       int             `json:"reps"`
	RecordedBy *string         `json:"recordedBy"`
	CreatedAt  time.Time       `json:"createdAt"`
	UpdatedAt  time.Time       `json:"updatedAt"`
}

// SessionLogNote is a member's note on the exercise.
type SessionLogNote struct {
	UserID    string    `json:"userId"`
	Note      string    `json:"note"`
	UpdatedBy *string   `json:"updatedBy"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// ViewSessionLog is ListSessionLog as the session page shows it: each
// exercise with its names, machine and tags in locale. Same access rules: an
// invitee gets ErrNotSessionMember, anyone else ErrSessionNotFound.
func ViewSessionLog(ctx context.Context, userID int64, sessionID uuid.UUID, locale string) ([]SessionLogEntry, error) {
	var (
		logged    []LoggedExercise
		summaries []sessionExerciseSummary
	)
	// The summaries read nothing a non-member may not see unless the log's
	// membership check passed: their result is dropped with its error.
	err := task.Run(ctx,
		func(ctx context.Context) (err error) {
			logged, err = ListSessionLog(ctx, userID, sessionID)
			return err
		},
		func(ctx context.Context) (err error) {
			summaries, err = db.Select[sessionExerciseSummary](ctx, sessionExerciseSummariesSQL, locale, sessionID)
			return err
		},
	)
	if err != nil {
		return nil, err
	}

	summaryByID := make(map[uuid.UUID]sessionExerciseSummary, len(summaries))
	for _, summary := range summaries {
		summaryByID[summary.SessionExerciseID] = summary
	}

	entries := make([]SessionLogEntry, 0, len(logged))
	for _, exercise := range logged {
		// Added between the two reads: the next reload shows it.
		summary, isKnown := summaryByID[exercise.ID]
		if !isKnown {
			continue
		}
		entries = append(entries, SessionLogEntry{
			ID:                       exercise.ID,
			Position:                 exercise.Position,
			Exercise:                 summary.ExerciseSummary,
			AddedBy:                  formatOptionalID(exercise.AddedBy),
			HasFormerParticipantData: summary.HasFormerParticipantData,
			Sets:                     toSessionLogSets(exercise.Sets),
			Notes:                    toSessionLogNotes(exercise.Notes),
		})
	}

	return entries, nil
}

// NewSessionLogSet is a logged set as the session page shows it (the set
// endpoints of E08-T04 answer it).
func NewSessionLogSet(set models.SessionSet) SessionLogSet {
	return SessionLogSet{
		ID:         set.ID,
		UserID:     formatID(set.UserID),
		SetNumber:  set.SetNumber,
		WeightKg:   set.WeightKg,
		Reps:       set.Reps,
		RecordedBy: formatOptionalID(set.RecordedBy),
		CreatedAt:  set.CreatedAt,
		UpdatedAt:  set.UpdatedAt,
	}
}

type sessionExerciseSummary struct {
	ExerciseSummary
	SessionExerciseID        uuid.UUID
	HasFormerParticipantData bool
}

// Bindings: locale, session id.
const sessionExerciseSummariesSQL = `
	with page as (
		select ` + exerciseSummaryColumns + `,
			session_exercise.id as session_exercise_id,
			exists (
				select 1 from session_sets
				where session_exercise_id = session_exercise.id and not is_session_member(session_id, user_id)
			) or exists (
				select 1 from session_exercise_notes
				where session_exercise_id = session_exercise.id and not is_session_member(session_id, user_id)
			) as has_former_participant_data
		from session_exercises as session_exercise
		` + exerciseSummaryJoins + `
		where session_exercise.session_id = ?
	)
	select page.*, ` + exerciseTagsColumn + `
	from page`

func toSessionLogSets(sets []models.SessionSet) []SessionLogSet {
	converted := make([]SessionLogSet, 0, len(sets))
	for _, set := range sets {
		converted = append(converted, NewSessionLogSet(set))
	}

	return converted
}

func toSessionLogNotes(notes []models.SessionExerciseNote) []SessionLogNote {
	converted := make([]SessionLogNote, 0, len(notes))
	for _, note := range notes {
		converted = append(converted, SessionLogNote{
			UserID:    formatID(note.UserID),
			Note:      note.Note,
			UpdatedBy: formatOptionalID(note.UpdatedBy),
			UpdatedAt: note.UpdatedAt,
		})
	}

	return converted
}

func formatOptionalID(id *int64) *string {
	if id == nil {
		return nil
	}
	formatted := formatID(*id)

	return &formatted
}

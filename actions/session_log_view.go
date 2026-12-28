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
	// PreviousBests are the lifters' bests before this session (E08-T08),
	// by user id; whoever has none is doing it for the first time.
	PreviousBests []PersonalBest `json:"previousBests"`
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

// SessionLogNote is a member's note on the exercise (E08-T06). UpdatedBy is
// who saved it last, with the name and photo its small avatar needs (they
// may have left the session since); nil once that user is gone.
type SessionLogNote struct {
	UserID    string     `json:"userId"`
	Note      string     `json:"note"`
	UpdatedBy *BuddyUser `json:"updatedBy"`
	UpdatedAt time.Time  `json:"updatedAt"`
}

// ViewSessionLog is ListSessionLog as the session page shows it: each
// exercise with its names, machine and tags in locale. Same access rules: an
// invitee gets ErrNotSessionMember, anyone else ErrSessionNotFound.
func ViewSessionLog(ctx context.Context, userID int64, sessionID uuid.UUID, locale string) ([]SessionLogEntry, error) {
	// Before the concurrent reads: a refusal among them would cancel the
	// others' queries, which closes their database connections.
	if err := ensureSessionReader(ctx, userID, sessionID); err != nil {
		return nil, err
	}

	var (
		logged      []LoggedExercise
		summaries   []sessionExerciseSummary
		noteEditors []noteEditor
		bests       map[uuid.UUID][]PersonalBest
	)
	err := task.Run(ctx,
		func(ctx context.Context) (err error) {
			logged, err = readSessionLog(ctx, sessionID)
			return err
		},
		func(ctx context.Context) (err error) {
			summaries, err = db.Select[sessionExerciseSummary](ctx, sessionExerciseSummariesSQL, locale, sessionID)
			return err
		},
		func(ctx context.Context) (err error) {
			noteEditors, err = db.Select[noteEditor](ctx, `
				select distinct editor.id, editor.name, editor.avatar_url
				from session_exercise_notes as noted
				join users as editor on editor.id = noted.updated_by
				where noted.session_id = ?`, sessionID)
			return err
		},
		func(ctx context.Context) (err error) {
			bests, err = findPreviousBests(ctx, sessionID)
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

	editorsByID := make(map[int64]BuddyUser, len(noteEditors))
	for _, editor := range noteEditors {
		editorsByID[editor.ID] = BuddyUser{ID: formatID(editor.ID), DisplayName: editor.Name, AvatarURL: editor.AvatarURL}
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
			Notes:                    toSessionLogNotes(exercise.Notes, editorsByID),
			PreviousBests:            previousBestsOf(bests, exercise.ID),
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

// NewSessionLogNote is a saved note as the session page shows it (the note
// endpoint of E08-T06 answers it); editor is who saved it.
func NewSessionLogNote(note models.SessionExerciseNote, editor *BuddyUser) SessionLogNote {
	return SessionLogNote{
		UserID:    formatID(note.UserID),
		Note:      note.Note,
		UpdatedBy: editor,
		UpdatedAt: note.UpdatedAt,
	}
}

// noteEditor is a user who last saved one of a session's notes.
type noteEditor struct {
	ID        int64
	Name      string
	AvatarURL *string `db:"avatar_url"`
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

func toSessionLogNotes(notes []models.SessionExerciseNote, editorsByID map[int64]BuddyUser) []SessionLogNote {
	converted := make([]SessionLogNote, 0, len(notes))
	for _, note := range notes {
		var editor *BuddyUser
		if note.UpdatedBy != nil {
			// Saved after the editors were read: the next reload names them.
			if found, isKnown := editorsByID[*note.UpdatedBy]; isKnown {
				editor = &found
			}
		}
		converted = append(converted, NewSessionLogNote(note, editor))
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

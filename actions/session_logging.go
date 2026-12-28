package actions

import (
	"context"
	"errors"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"go.laravel.com/db"
	"go.laravel.com/numeric"
	"go.laravel.com/task"
	"uuid"

	"app/events"
	"app/models"
)

// Logging in a gym session (E08-T01): its exercises, each participant's sets
// and notes. Any member logs for any member (D2); nobody else, and nothing
// once the session is cancelled or locked (D7). Each write locks the session
// row first (as every session change does), checks the edit lock, and runs as
// the acting user, so the database triggers of the session logging migration
// hold the same rules and fill added_by / recorded_by / updated_by from it.

var (
	ErrSessionExerciseNotFound  = errors.New("session exercise not found")
	ErrSetNotFound              = errors.New("set not found")
	ErrExerciseAlreadyInSession = errors.New("the exercise is already in the session")
	// ErrParticipantNotMember is a set or note for someone who isn't an
	// accepted participant (any more): invitees haven't joined, and the sets
	// of someone who left or was removed stay as they were (Q4).
	ErrParticipantNotMember = errors.New("sets and notes are logged only for the session's accepted participants")
	// ErrFormerParticipantSets keeps a session exercise holding sets or notes
	// of someone who left or was removed: deleting it would take them out of
	// that person's history (Q4).
	ErrFormerParticipantSets = errors.New("a former participant logged in this exercise")
	// ErrSetIDTaken: a client-chosen set id (LogSetWithID) belongs to
	// another exercise's or participant's set.
	ErrSetIDTaken       = errors.New("the set id is taken")
	ErrInvalidSetValues = errors.New("a set's weight is 0 to 9999.99 kg with at most 2 decimals and its reps 1 to 999")
	ErrNoteTooLong      = errors.New("a note is at most 1000 characters")
)

// SetValues are what a participant lifted in a set.
type SetValues struct {
	WeightKg numeric.Decimal
	Reps     int
}

// LoggedExercise is a session exercise with the sets (by participant, then
// set number) and notes of the session's members.
type LoggedExercise struct {
	models.SessionExercise
	Sets  []models.SessionSet          `json:"sets"`
	Notes []models.SessionExerciseNote `json:"notes"`
}

const maxNoteLength = 1000

// SQLSTATEs of the session logging triggers (database/migrations, session
// logging). GS006 (no acting user) and GS007 (an unchangeable column) are
// programming errors the actions never cause, so they stay unmapped.
const (
	sessionNotEditableState = "GS004"
	notLoggingMemberState   = "GS005"
	numericOverflowState    = "22003"
)

// AddSessionExercise appends an exercise to a session userID is a member of.
// An exercise already in the session is ErrExerciseAlreadyInSession, an
// unknown one ErrExerciseNotFound.
func AddSessionExercise(ctx context.Context, userID int64, sessionID, exerciseID uuid.UUID) (models.SessionExercise, error) {
	return db.TransactionValue(ctx, func(ctx context.Context) (models.SessionExercise, error) {
		if _, err := lockLoggingSession(ctx, userID, sessionID); err != nil {
			return models.SessionExercise{}, err
		}

		sessionExercise, err := db.SelectOne[models.SessionExercise](ctx,
			"insert into session_exercises (id, session_id, exercise_id) values (?, ?, ?) returning *",
			uuid.New(), sessionID, exerciseID)
		switch {
		case db.IsUniqueViolation(err):
			return models.SessionExercise{}, ErrExerciseAlreadyInSession
		case db.FailureOf(err) == db.ForeignKeyViolation:
			return models.SessionExercise{}, ErrExerciseNotFound
		case err != nil:
			return models.SessionExercise{}, loggingWriteError(err)
		}

		changed := events.NewSessionChanged(sessionID, userID, events.SessionExercisesChanged).ForSessionExercise(sessionExercise.ID)

		return sessionExercise, dispatchSessionChange(ctx, changed)
	})
}

// RemoveSessionExercise takes an exercise out of a session with its sets and
// notes, for everyone. One holding sets or notes of a former participant
// stays (ErrFormerParticipantSets).
func RemoveSessionExercise(ctx context.Context, userID int64, sessionExerciseID uuid.UUID) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		sessionExercise, err := lockSessionExerciseForLogging(ctx, userID, sessionExerciseID)
		if err != nil {
			return err
		}

		hasFormerParticipantSets, err := db.SelectOne[bool](ctx, `
			select exists (
				select 1 from session_sets
				where session_exercise_id = ? and not is_session_member(session_id, user_id)
			) or exists (
				select 1 from session_exercise_notes
				where session_exercise_id = ? and not is_session_member(session_id, user_id)
			)`,
			sessionExercise.ID, sessionExercise.ID)
		if err != nil {
			return err
		}
		if hasFormerParticipantSets {
			return ErrFormerParticipantSets
		}

		if _, err := db.Exec(ctx, "delete from session_exercises where id = ?", sessionExercise.ID); err != nil {
			return loggingWriteError(err)
		}

		return dispatchSessionChange(ctx, events.NewSessionChanged(sessionExercise.SessionID, userID, events.SessionExercisesChanged).
			ForSessionExercise(sessionExercise.ID))
	})
}

// MoveSessionExercise moves an exercise of a session to position (1 = first)
// in the session's order, for everyone; the others keep their order. A
// position past the end moves it last. The positions are renumbered 1..n in
// one statement (the unique position is deferrable to the statement's end).
func MoveSessionExercise(ctx context.Context, userID int64, sessionExerciseID uuid.UUID, position int) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		sessionExercise, err := lockSessionExerciseForLogging(ctx, userID, sessionExerciseID)
		if err != nil {
			return err
		}

		orderedIDs, err := db.Select[uuid.UUID](ctx,
			"select id from session_exercises where session_id = ? order by position", sessionExercise.SessionID)
		if err != nil {
			return err
		}
		reorderedIDs := moveID(orderedIDs, sessionExercise.ID, position)

		rows := make([]string, 0, len(reorderedIDs))
		bindings := make([]any, 0, 2*len(reorderedIDs))
		for index, id := range reorderedIDs {
			rows = append(rows, "(?::uuid, ?::integer)")
			bindings = append(bindings, id, index+1)
		}
		moved, err := db.Exec(ctx, `
			update session_exercises as moved set position = reordered.position
			from (values `+strings.Join(rows, ", ")+`) as reordered (id, position)
			where moved.id = reordered.id and moved.position <> reordered.position`,
			bindings...)
		if err != nil {
			return loggingWriteError(err)
		}
		// Moving to where it already is changes nothing.
		if movedCount, err := moved.RowsAffected(); err != nil || movedCount == 0 {
			return err
		}

		return dispatchSessionChange(ctx, events.NewSessionChanged(sessionExercise.SessionID, userID, events.SessionExercisesChanged).
			ForSessionExercise(sessionExercise.ID))
	})
}

// LogSet adds participantID's next set of a session exercise; userID, who
// types it, may be anyone in the session (D2). The database numbers the set
// and records userID as recorded_by.
func LogSet(ctx context.Context, userID int64, sessionExerciseID uuid.UUID, participantID int64, values SetValues) (models.SessionSet, error) {
	return LogSetWithID(ctx, userID, uuid.New(), sessionExerciseID, participantID, values)
}

// LogSetWithID is LogSet with the set's id chosen by the client (E08-T04), so
// logging is idempotent: sending a set again (Retry after an answer that
// never arrived) answers the set already saved under that id instead of
// adding it twice, and a realtime echo of it can be matched (E08-T07). An id
// taken by another exercise's or participant's set is ErrSetIDTaken.
func LogSetWithID(ctx context.Context, userID int64, setID, sessionExerciseID uuid.UUID, participantID int64, values SetValues) (models.SessionSet, error) {
	sets, err := LogSets(ctx, userID, sessionExerciseID, participantID, []NewSet{{ID: setID, Values: values}})
	if err != nil {
		return models.SessionSet{}, err
	}

	return sets[0], nil
}

// NewSet is a set to log with the id the client chose for it.
type NewSet struct {
	ID     uuid.UUID
	Values SetValues
}

// LogSets logs several of participantID's next sets of a session exercise
// at once, numbered in the given order (E08-T05's **Copy all**): all of them
// or, on any error, none. Each set is idempotent by its id, as in
// LogSetWithID, so sending the same sets again answers the saved ones.
func LogSets(ctx context.Context, userID int64, sessionExerciseID uuid.UUID, participantID int64, newSets []NewSet) ([]models.SessionSet, error) {
	for _, newSet := range newSets {
		if err := validateSetValues(newSet.Values); err != nil {
			return nil, err
		}
	}

	return db.TransactionValue(ctx, func(ctx context.Context) ([]models.SessionSet, error) {
		sessionExercise, err := lockSessionExerciseForLogging(ctx, userID, sessionExerciseID)
		if err != nil {
			return nil, err
		}
		if err := ensureLoggingParticipant(ctx, sessionExercise.SessionID, participantID); err != nil {
			return nil, err
		}

		sets := make([]models.SessionSet, 0, len(newSets))
		setIDs := make([]uuid.UUID, 0, len(newSets))
		for _, newSet := range newSets {
			set, err := insertSetOnce(ctx, sessionExercise.ID, participantID, newSet)
			if err != nil {
				return nil, err
			}
			sets = append(sets, set)
			setIDs = append(setIDs, set.ID)
		}

		changed := events.NewSessionChanged(sessionExercise.SessionID, userID, events.SessionSetsChanged).
			ForSessionExercise(sessionExercise.ID).
			ForParticipant(participantID).
			WithSets(setIDs...)

		return sets, dispatchSessionChange(ctx, changed)
	})
}

// UpdateSet changes a set's weight and reps; userID becomes its recorded_by.
func UpdateSet(ctx context.Context, userID int64, setID uuid.UUID, values SetValues) (models.SessionSet, error) {
	if err := validateSetValues(values); err != nil {
		return models.SessionSet{}, err
	}

	return db.TransactionValue(ctx, func(ctx context.Context) (models.SessionSet, error) {
		if _, err := lockSetForLogging(ctx, userID, setID); err != nil {
			return models.SessionSet{}, err
		}

		set, err := db.SelectOne[models.SessionSet](ctx,
			"update session_sets set weight_kg = ?, reps = ? where id = ? returning *",
			values.WeightKg, values.Reps, setID)
		if err != nil {
			return models.SessionSet{}, loggingWriteError(err)
		}

		return set, dispatchSessionChange(ctx, setChanged(userID, set))
	})
}

// DeleteSet deletes a set; the participant's later sets of that exercise move
// up a number (the database renumbers them).
func DeleteSet(ctx context.Context, userID int64, setID uuid.UUID) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		set, err := lockSetForLogging(ctx, userID, setID)
		if err != nil {
			return err
		}

		if _, err := db.Exec(ctx, "delete from session_sets where id = ?", setID); err != nil {
			return loggingWriteError(err)
		}

		return dispatchSessionChange(ctx, setChanged(userID, set))
	})
}

// SaveSessionExerciseNote sets participantID's note on a session exercise;
// any member may (D2), and userID becomes its updated_by. The note is
// trimmed; a blank one deletes the note and answers nil.
func SaveSessionExerciseNote(ctx context.Context, userID int64, sessionExerciseID uuid.UUID, participantID int64, note string) (*models.SessionExerciseNote, error) {
	note = strings.TrimSpace(note)
	if utf8.RuneCountInString(note) > maxNoteLength {
		return nil, ErrNoteTooLong
	}

	return db.TransactionValue(ctx, func(ctx context.Context) (*models.SessionExerciseNote, error) {
		sessionExercise, err := lockSessionExerciseForLogging(ctx, userID, sessionExerciseID)
		if err != nil {
			return nil, err
		}
		if err := ensureLoggingParticipant(ctx, sessionExercise.SessionID, participantID); err != nil {
			return nil, err
		}

		changed := events.NewSessionChanged(sessionExercise.SessionID, userID, events.SessionNotesChanged).
			ForSessionExercise(sessionExercise.ID).
			ForParticipant(participantID)
		if note == "" {
			_, err := db.Exec(ctx, "delete from session_exercise_notes where session_exercise_id = ? and user_id = ?",
				sessionExercise.ID, participantID)
			if err != nil {
				return nil, loggingWriteError(err)
			}

			return nil, dispatchSessionChange(ctx, changed)
		}

		saved, err := db.SelectOne[models.SessionExerciseNote](ctx, `
			insert into session_exercise_notes (session_exercise_id, user_id, note)
			values (?, ?, ?)
			on conflict (session_exercise_id, user_id) do update set note = excluded.note
			returning *`,
			sessionExercise.ID, participantID, note)
		if err != nil {
			return nil, loggingWriteError(err)
		}

		return &saved, dispatchSessionChange(ctx, changed)
	})
}

// ListSessionLog reads what was logged in a session, in the session's order,
// for one of its members: an invitee gets ErrNotSessionMember, anyone else
// ErrSessionNotFound. Sets and notes of someone who left or was removed are
// left out (Q4: they stay in that person's own history only). Like every
// session read, it never looks at buddy connections.
func ListSessionLog(ctx context.Context, userID int64, sessionID uuid.UUID) ([]LoggedExercise, error) {
	if err := ensureSessionReader(ctx, userID, sessionID); err != nil {
		return nil, err
	}

	return readSessionLog(ctx, sessionID)
}

// readSessionLog is ListSessionLog without its membership check, for callers
// that have made it.
func readSessionLog(ctx context.Context, sessionID uuid.UUID) ([]LoggedExercise, error) {
	var (
		sessionExercises []models.SessionExercise
		sets             []models.SessionSet
		notes            []models.SessionExerciseNote
	)
	err := task.Run(ctx,
		func(ctx context.Context) (err error) {
			sessionExercises, err = db.Select[models.SessionExercise](ctx,
				"select * from session_exercises where session_id = ? order by position", sessionID)
			return err
		},
		func(ctx context.Context) (err error) {
			sets, err = db.Select[models.SessionSet](ctx, `
				select logged.* from session_sets as logged
				join session_participants as member
					on member.session_id = logged.session_id and member.user_id = logged.user_id and member.invite_status = 'accepted'
				where logged.session_id = ?
				order by logged.user_id, logged.set_number`, sessionID)
			return err
		},
		func(ctx context.Context) (err error) {
			notes, err = db.Select[models.SessionExerciseNote](ctx, `
				select noted.* from session_exercise_notes as noted
				join session_participants as member
					on member.session_id = noted.session_id and member.user_id = noted.user_id and member.invite_status = 'accepted'
				where noted.session_id = ?
				order by noted.user_id`, sessionID)
			return err
		},
	)
	if err != nil {
		return nil, err
	}

	logged := make([]LoggedExercise, len(sessionExercises))
	indexByID := make(map[uuid.UUID]int, len(sessionExercises))
	for index, sessionExercise := range sessionExercises {
		logged[index] = LoggedExercise{SessionExercise: sessionExercise, Sets: []models.SessionSet{}, Notes: []models.SessionExerciseNote{}}
		indexByID[sessionExercise.ID] = index
	}
	// The three reads aren't one snapshot: a set of an exercise removed in
	// between has no exercise to go with, so it is skipped.
	for _, set := range sets {
		if index, isKnown := indexByID[set.SessionExerciseID]; isKnown {
			logged[index].Sets = append(logged[index].Sets, set)
		}
	}
	for _, note := range notes {
		if index, isKnown := indexByID[note.SessionExerciseID]; isKnown {
			logged[index].Notes = append(logged[index].Notes, note)
		}
	}

	return logged, nil
}

// lockLoggingSession locks a session userID is a member of for a logging
// write: it must be editable (ErrSessionClosed, ErrSessionLocked), and the
// rest of the transaction runs as userID for the triggers.
func lockLoggingSession(ctx context.Context, userID int64, sessionID uuid.UUID) (models.GymSession, error) {
	session, err := lockMemberSession(ctx, userID, sessionID)
	if err != nil {
		return models.GymSession{}, err
	}
	if err := ensureSessionEditable(ctx, session); err != nil {
		return models.GymSession{}, err
	}

	return session, setActingUser(ctx, userID)
}

// lockSessionExerciseForLogging locks the session of a session exercise (see
// lockLoggingSession) and reads the session exercise again under that lock,
// as it may have been removed meanwhile.
func lockSessionExerciseForLogging(ctx context.Context, userID int64, sessionExerciseID uuid.UUID) (models.SessionExercise, error) {
	sessionID, err := db.SelectOne[uuid.UUID](ctx, "select session_id from session_exercises where id = ?", sessionExerciseID)
	if db.IsNotFound(err) {
		return models.SessionExercise{}, ErrSessionExerciseNotFound
	}
	if err != nil {
		return models.SessionExercise{}, err
	}
	if _, err := lockLoggingSession(ctx, userID, sessionID); err != nil {
		return models.SessionExercise{}, err
	}

	sessionExercise, err := db.SelectOne[models.SessionExercise](ctx, "select * from session_exercises where id = ?", sessionExerciseID)
	if db.IsNotFound(err) {
		return models.SessionExercise{}, ErrSessionExerciseNotFound
	}

	return sessionExercise, err
}

// lockSetForLogging locks the session of a set (see lockLoggingSession) and
// reads the set again under that lock. Only a member's set changes: what a
// former participant logged stays as it was (ErrParticipantNotMember).
func lockSetForLogging(ctx context.Context, userID int64, setID uuid.UUID) (models.SessionSet, error) {
	sessionID, err := db.SelectOne[uuid.UUID](ctx, "select session_id from session_sets where id = ?", setID)
	if db.IsNotFound(err) {
		return models.SessionSet{}, ErrSetNotFound
	}
	if err != nil {
		return models.SessionSet{}, err
	}
	if _, err := lockLoggingSession(ctx, userID, sessionID); err != nil {
		return models.SessionSet{}, err
	}

	set, err := db.SelectOne[models.SessionSet](ctx, "select * from session_sets where id = ?", setID)
	if db.IsNotFound(err) {
		return models.SessionSet{}, ErrSetNotFound
	}
	if err != nil {
		return models.SessionSet{}, err
	}

	return set, ensureLoggingParticipant(ctx, sessionID, set.UserID)
}

// ensureLoggingParticipant checks that sets and notes are for a member. It
// reads is_session_member, like the triggers, never buddy_connections.
func ensureLoggingParticipant(ctx context.Context, sessionID uuid.UUID, participantID int64) error {
	isMember, err := db.SelectOne[bool](ctx, "select is_session_member(?, ?)", sessionID, participantID)
	if err != nil {
		return err
	}
	if !isMember {
		return ErrParticipantNotMember
	}

	return nil
}

// setActingUser makes the rest of the transaction write as userID: the
// triggers read it with acting_user_id() (the epic's uid()). Local to the
// transaction, so a pooled connection never carries it over.
func setActingUser(ctx context.Context, userID int64) error {
	_, err := db.Exec(ctx, "select set_config('app.acting_user_id', ?, true)", strconv.FormatInt(userID, 10))

	return err
}

// validateSetValues refuses weights with more than 2 decimals, which
// numeric(6,2) would round silently; the ranges are the table's checks.
// insertSetOnce inserts a set under its id, or answers the set already
// saved under it. The caller holds the session's lock, which serializes two
// sends of the same set.
func insertSetOnce(ctx context.Context, sessionExerciseID uuid.UUID, participantID int64, newSet NewSet) (models.SessionSet, error) {
	existing, err := db.SelectOne[models.SessionSet](ctx, "select * from session_sets where id = ?", newSet.ID)
	switch {
	case err == nil && existing.SessionExerciseID == sessionExerciseID && existing.UserID == participantID:
		return existing, nil
	case err == nil:
		return models.SessionSet{}, ErrSetIDTaken
	case !db.IsNotFound(err):
		return models.SessionSet{}, err
	}

	set, err := db.SelectOne[models.SessionSet](ctx, `
		insert into session_sets (id, session_exercise_id, user_id, weight_kg, reps)
		values (?, ?, ?, ?, ?)
		returning *`,
		newSet.ID, sessionExerciseID, participantID, newSet.Values.WeightKg, newSet.Values.Reps)

	return set, loggingWriteError(err)
}

func setChanged(userID int64, set models.SessionSet) events.SessionChanged {
	return events.NewSessionChanged(set.SessionID, userID, events.SessionSetsChanged).
		ForSessionExercise(set.SessionExerciseID).
		ForParticipant(set.UserID).
		WithSets(set.ID)
}

func validateSetValues(values SetValues) error {
	if !values.WeightKg.Round(2).Equal(values.WeightKg) {
		return ErrInvalidSetValues
	}

	return nil
}

// loggingWriteError maps what the database refuses to the actions' errors.
// The trigger codes only appear if a check here missed a case.
func loggingWriteError(err error) error {
	switch {
	case err == nil:
		return nil
	case db.FailureOf(err) == db.CheckViolation, sqlState(err) == numericOverflowState:
		return ErrInvalidSetValues
	case sqlState(err) == sessionNotEditableState:
		return ErrSessionLocked
	case sqlState(err) == notLoggingMemberState:
		return ErrNotSessionMember
	default:
		return err
	}
}

// moveID is ids with id taken out and put back at position (1-based,
// clamped to the list).
func moveID(ids []uuid.UUID, id uuid.UUID, position int) []uuid.UUID {
	others := make([]uuid.UUID, 0, len(ids))
	for _, candidate := range ids {
		if candidate != id {
			others = append(others, candidate)
		}
	}
	index := min(max(position-1, 0), len(others))

	return slices.Insert(others, index, id)
}

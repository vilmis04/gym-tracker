package actions

import (
	"context"
	"slices"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/numeric"
	"uuid"

	"app/models"
)

// The last attempt (E08-T03, decision D6): a user's sets of an exercise in
// their most recent other session that has at least one of them. "Most
// recent" orders sessions by started_at, else scheduled_at; cancelled
// sessions don't count. Sets of a session the user has since left or been
// removed from still count: they stay that user's history (Q4).

// LastAttempt is what a user lifted the last time they did an exercise.
type LastAttempt struct {
	SessionID uuid.UUID `json:"sessionId"`
	// SessionDate is when the session started, else when it was scheduled
	// (UTC).
	SessionDate time.Time        `json:"sessionDate"`
	Sets        []LastAttemptSet `json:"sets"`
	// Note is the user's note on the exercise in that session, if any.
	Note *string `json:"note"`
}

// LastAttemptSet is one set of a last attempt, by set number.
type LastAttemptSet struct {
	SetNumber int `json:"setNumber"`
	// WeightKg encodes as a string such as "57.50", like a logged set's.
	WeightKg numeric.Decimal `json:"weightKg"`
	Reps     int             `json:"reps"`
}

// SessionLastAttempts are the last attempts of the members of a session at
// one of its exercises.
type SessionLastAttempts struct {
	ExerciseID   uuid.UUID                `json:"exerciseId"`
	Participants []ParticipantLastAttempt `json:"participants"`
}

// ParticipantLastAttempt is a member's last attempt, null when they never did
// the exercise in another session. UserID is a decimal string, like the
// session page's participants.
type ParticipantLastAttempt struct {
	UserID      string       `json:"userId"`
	LastAttempt *LastAttempt `json:"lastAttempt"`
	// CanOpenSession tells whether the reader may open the last attempt's
	// session page (they are in it, accepted or invited): a buddy's last
	// attempt is often in a session the reader wasn't part of, whose page
	// would answer 404 (E08-T05 links to it only when this is true).
	CanOpenSession bool `json:"canOpenSession"`
}

// LastAttemptsFilter narrows what ViewSessionLastAttempts answers. Both parts
// are optional.
type LastAttemptsFilter struct {
	// ExerciseID keeps one exercise of the session (none if the session
	// doesn't have it).
	ExerciseID *uuid.UUID
	// ParticipantIDs keeps these users; whoever isn't an accepted
	// participant of the session is left out.
	ParticipantIDs []int64
}

// ViewSessionLastAttempts reads, in one query, the last attempt of every
// accepted participant of a session at each of its exercises (in the
// session's order, participants by id), for a member of it: an invitee gets
// ErrNotSessionMember, anyone else ErrSessionNotFound. The session itself is
// never the last attempt, whatever its date.
//
// Sharing a session is what lets members see each other's last attempts
// (taken from any of their sessions, as D6 says), so only the session's
// exercises and its accepted participants are answered: a user who isn't one
// is left out, not refused, so a participant who just left doesn't fail the
// whole read.
func ViewSessionLastAttempts(ctx context.Context, userID int64, sessionID uuid.UUID, filter LastAttemptsFilter) ([]SessionLastAttempts, error) {
	if err := ensureSessionReader(ctx, userID, sessionID); err != nil {
		return nil, err
	}

	exerciseIDs, err := db.Select[uuid.UUID](ctx, `
		select exercise_id from session_exercises
		where session_id = ? and (?::uuid is null or exercise_id = ?::uuid)
		order by position`, sessionID, filter.ExerciseID, filter.ExerciseID)
	if err != nil {
		return nil, err
	}
	memberIDs, err := db.Select[int64](ctx, `
		select user_id from session_participants
		where session_id = ? and invite_status = 'accepted'
		order by user_id`, sessionID)
	if err != nil {
		return nil, err
	}
	if filter.ParticipantIDs != nil {
		memberIDs = slices.DeleteFunc(memberIDs, func(memberID int64) bool {
			return !slices.Contains(filter.ParticipantIDs, memberID)
		})
	}

	attempts, err := findLastAttempts(ctx, exerciseIDs, memberIDs, &sessionID)
	if err != nil {
		return nil, err
	}

	openableSessionIDs, err := findOpenableSessions(ctx, userID, attempts)
	if err != nil {
		return nil, err
	}

	answer := make([]SessionLastAttempts, 0, len(exerciseIDs))
	for _, exerciseID := range exerciseIDs {
		participants := make([]ParticipantLastAttempt, 0, len(memberIDs))
		for _, memberID := range memberIDs {
			attempt := attempts[lastAttemptKey{exerciseID: exerciseID, userID: memberID}]
			participants = append(participants, ParticipantLastAttempt{
				UserID:         formatID(memberID),
				LastAttempt:    attempt,
				CanOpenSession: attempt != nil && slices.Contains(openableSessionIDs, attempt.SessionID),
			})
		}
		answer = append(answer, SessionLastAttempts{ExerciseID: exerciseID, Participants: participants})
	}

	return answer, nil
}

type lastAttemptKey struct {
	exerciseID uuid.UUID
	userID     int64
}

type lastAttemptRow struct {
	ExerciseID  uuid.UUID
	UserID      int64
	SessionID   uuid.UUID
	SessionDate time.Time
	Sets        db.JSON[[]LastAttemptSet]
	Note        *string
}

// findLastAttempts reads the last attempt of each user at each exercise in
// one query, skipping excludeSessionID (the session being logged; nil for
// none). A pair without one has no entry. It checks no access: callers
// decide whose attempts a reader may see.
func findLastAttempts(ctx context.Context, exerciseIDs []uuid.UUID, userIDs []int64, excludeSessionID *uuid.UUID) (map[lastAttemptKey]*LastAttempt, error) {
	attempts := map[lastAttemptKey]*LastAttempt{}
	if len(exerciseIDs) == 0 || len(userIDs) == 0 {
		return attempts, nil
	}
	rows, err := db.Select[lastAttemptRow](ctx, LastAttemptsSQL, exerciseIDs, userIDs, excludeSessionID)
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		attempts[lastAttemptKey{exerciseID: row.ExerciseID, userID: row.UserID}] = &LastAttempt{
			SessionID:   row.SessionID,
			SessionDate: row.SessionDate,
			Sets:        row.Sets.V,
			Note:        row.Note,
		}
	}

	return attempts, nil
}

// findOpenableSessions keeps the last attempts' sessions whose page the
// reader may open (FindSession's rule: accepted or invited).
func findOpenableSessions(ctx context.Context, userID int64, attempts map[lastAttemptKey]*LastAttempt) ([]uuid.UUID, error) {
	sessionIDs := make([]uuid.UUID, 0, len(attempts))
	for _, attempt := range attempts {
		sessionIDs = append(sessionIDs, attempt.SessionID)
	}
	if len(sessionIDs) == 0 {
		return nil, nil
	}

	return db.Select[uuid.UUID](ctx, `
		select session_id from session_participants
		where user_id = ? and invite_status in ('invited', 'accepted') and session_id = any(?::uuid[])`,
		userID, sessionIDs)
}

// ensureSessionReader lets an accepted participant of the session read what
// was logged in it: an invitee gets ErrNotSessionMember, anyone else
// ErrSessionNotFound (as ListSessionLog answers).
func ensureSessionReader(ctx context.Context, userID int64, sessionID uuid.UUID) error {
	statuses, err := db.Select[string](ctx,
		"select invite_status from session_participants where session_id = ? and user_id = ?", sessionID, userID)
	if err != nil {
		return err
	}
	if len(statuses) == 0 || (statuses[0] != string(models.InviteInvited) && statuses[0] != string(models.InviteAccepted)) {
		return ErrSessionNotFound
	}
	if statuses[0] != string(models.InviteAccepted) {
		return ErrNotSessionMember
	}

	return nil
}

// LastAttemptsSQL is findLastAttempts' query: for each (exercise, user)
// pair, the latest session holding a set of the user's of that exercise,
// then that session's sets and note of theirs. Bindings: exercise ids and
// user ids as arrays, the session to skip (null for none). Exported
// only for the load test's EXPLAIN (TestLastAttemptsAreFastWithTwoYearsOfData).
const LastAttemptsSQL = `
	select requested.exercise_id, requested.user_id, attempt.session_id, attempt.session_date,
		(
			select json_agg(json_build_object('setNumber', logged.set_number, 'weightKg', logged.weight_kg, 'reps', logged.reps)
				order by logged.set_number)
			from session_sets as logged
			where logged.user_id = requested.user_id and logged.exercise_id = requested.exercise_id
				and logged.session_id = attempt.session_id
		) as sets,
		note.note
	from (
		select exercise_id, user_id
		from unnest(?::uuid[]) as exercise_id
		cross join unnest(?::bigint[]) as user_id
	) as requested
	cross join lateral (
		select session.id as session_id, coalesce(session.started_at, session.scheduled_at) as session_date
		from gym_sessions as session
		where session.id in (
				select logged.session_id from session_sets as logged
				where logged.user_id = requested.user_id and logged.exercise_id = requested.exercise_id
			)
			and session.status <> 'cancelled'
			and session.id is distinct from ?::uuid
		order by session_date desc, session.id desc
		limit 1
	) as attempt
	left join session_exercises as session_exercise
		on session_exercise.session_id = attempt.session_id and session_exercise.exercise_id = requested.exercise_id
	left join session_exercise_notes as note
		on note.session_exercise_id = session_exercise.id and note.user_id = requested.user_id`

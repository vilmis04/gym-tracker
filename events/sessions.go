package events

import (
	"strconv"

	"go.laravel.com/broadcast"
	"uuid"
)

// SessionChange is what changed in a gym session, which decides what an open
// session page reloads (E08-T07).
type SessionChange string

const (
	// SessionExercisesChanged: an exercise was added, removed or moved.
	SessionExercisesChanged SessionChange = "exercises"
	// SessionSetsChanged: sets were logged, edited or deleted.
	SessionSetsChanged SessionChange = "sets"
	// SessionNotesChanged: a participant's note was saved or cleared.
	SessionNotesChanged SessionChange = "notes"
	// SessionParticipantsChanged: someone was invited, joined, declined,
	// left or was removed.
	SessionParticipantsChanged SessionChange = "participants"
	// SessionDetailsChanged: the status, title, location or time.
	SessionDetailsChanged SessionChange = "session"
)

// SessionChanged tells the members viewing a session that someone changed
// it, so their page reloads what changed. It carries ids only: whoever still
// holds the subscription after leaving learns nothing from it, and the page
// reads the data through its own authorized reload. The tab that made the
// change is left out (broadcast.ToOthers); the set ids, which the client
// chose (E08-T04), let a device recognise its own sets if it ever gets one
// back.
type SessionChanged struct {
	SessionID string        `json:"sessionId"`
	Change    SessionChange `json:"change"`
	// ActorID is who made the change (a decimal string, like page user ids);
	// nil when they deleted their account.
	ActorID           *string  `json:"actorId"`
	SessionExerciseID *string  `json:"sessionExerciseId"`
	SetIDs            []string `json:"setIds"`
	// ParticipantID is whose note changed, or who joined or left.
	ParticipantID *string `json:"participantId"`
}

// NewSessionChanged is a change of sessionID by actorID with no details.
func NewSessionChanged(sessionID uuid.UUID, actorID int64, change SessionChange) SessionChanged {
	id := strconv.FormatInt(actorID, 10)

	return SessionChanged{SessionID: sessionID.String(), Change: change, ActorID: &id, SetIDs: []string{}}
}

// NewSessionAccountDeleted is a participant gone with their account: it
// doesn't say who, as broadcasts are kept for a while when they fail.
func NewSessionAccountDeleted(sessionID uuid.UUID) SessionChanged {
	return SessionChanged{SessionID: sessionID.String(), Change: SessionParticipantsChanged, SetIDs: []string{}}
}

// ForSessionExercise names the session exercise the change was in.
func (e SessionChanged) ForSessionExercise(sessionExerciseID uuid.UUID) SessionChanged {
	id := sessionExerciseID.String()
	e.SessionExerciseID = &id

	return e
}

// ForParticipant names whose note changed, or who joined or left.
func (e SessionChanged) ForParticipant(participantID int64) SessionChanged {
	id := strconv.FormatInt(participantID, 10)
	e.ParticipantID = &id

	return e
}

// WithSets lists the sets that changed.
func (e SessionChanged) WithSets(setIDs ...uuid.UUID) SessionChanged {
	e.SetIDs = make([]string, 0, len(setIDs))
	for _, setID := range setIDs {
		e.SetIDs = append(e.SetIDs, setID.String())
	}

	return e
}

func (e SessionChanged) BroadcastOn() []broadcast.Channel {
	return []broadcast.Channel{SessionChannel(e.SessionID)}
}

// SessionChannel is a session's presence channel: its accepted members
// subscribe (routes/channels.go), hear its changes and see who else has the
// session open.
func SessionChannel(sessionID string) broadcast.Channel {
	return broadcast.Presence("sessions." + sessionID)
}

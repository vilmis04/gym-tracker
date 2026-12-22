package feature_test

import (
	"slices"
	"strings"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// Sessions are authorized in actions/sessions.go and kept consistent by the
// triggers of the gym sessions migration; these tests stand in for the RLS
// tests of E07-T01 (see the epic's Done note).

func makeBuddies(t *testing.T, client *laraveltest.Client, first, second models.User) {
	t.Helper()

	if _, err := actions.SendBuddyRequest(client.Context(), first.ID, second.ID); err != nil {
		t.Fatal(err)
	}
	if err := actions.AnswerBuddyRequest(client.Context(), second.ID, first.ID, models.BuddyAccepted); err != nil {
		t.Fatal(err)
	}
}

func createSession(t *testing.T, client *laraveltest.Client, owner models.User, status models.SessionStatus) models.GymSession {
	t.Helper()

	session, err := actions.CreateSession(client.Context(), owner.ID, actions.SessionFields{ScheduledAt: time.Now()}, status)
	if err != nil {
		t.Fatal(err)
	}

	return session
}

// joinSession invites a buddy of the owner and has them accept.
func joinSession(t *testing.T, client *laraveltest.Client, session models.GymSession, participant models.User) {
	t.Helper()

	if err := actions.InviteToSession(client.Context(), *session.OwnerID, session.ID, participant.ID); err != nil {
		t.Fatal(err)
	}
	if err := actions.AcceptSessionInvitation(client.Context(), participant.ID, session.ID); err != nil {
		t.Fatal(err)
	}
}

func changeStatus(t *testing.T, client *laraveltest.Client, user models.User, session models.GymSession, status models.SessionStatus) models.GymSession {
	t.Helper()

	changed, err := actions.ChangeSessionStatus(client.Context(), user.ID, session.ID, status)
	if err != nil {
		t.Fatal(err)
	}

	return changed
}

func findSession(t *testing.T, client *laraveltest.Client, user models.User, sessionID uuid.UUID) actions.SessionDetails {
	t.Helper()

	details, err := actions.FindSession(client.Context(), user.ID, sessionID)
	if err != nil {
		t.Fatal(err)
	}

	return details
}

func assertInviteStatus(t *testing.T, client *laraveltest.Client, session models.GymSession, user models.User, want models.InviteStatus) {
	t.Helper()

	client.AssertDatabaseHas("session_participants", db.Values{
		"session_id": session.ID, "user_id": user.ID, "invite_status": want,
	})
}

func isSessionMember(t *testing.T, client *laraveltest.Client, session models.GymSession, user models.User) bool {
	t.Helper()

	isMember, err := db.SelectOne[bool](client.Context(), "select is_session_member(?, ?)", session.ID, user.ID)
	if err != nil {
		t.Fatal(err)
	}

	return isMember
}

// backdateCompletion moves a completed session's completed_at days back: the
// database's clock (utc_now(), which the edit window reads) doesn't travel
// with the test's, so the completion moves instead.
func backdateCompletion(t *testing.T, client *laraveltest.Client, session models.GymSession, days int) {
	t.Helper()

	_, err := db.Exec(client.Context(), "update gym_sessions set completed_at = utc_now() - make_interval(days => ?) where id = ?", days, session.ID)
	if err != nil {
		t.Fatal(err)
	}
}

func isSessionEditable(t *testing.T, client *laraveltest.Client, sessionID uuid.UUID) bool {
	t.Helper()

	isEditable, err := actions.IsSessionEditable(client.Context(), sessionID)
	if err != nil {
		t.Fatal(err)
	}

	return isEditable
}

func assertSQLState(t *testing.T, err error, want string) {
	t.Helper()

	if err == nil || !strings.Contains(err.Error(), want) {
		t.Fatalf("got error %v, want SQLSTATE %s", err, want)
	}
}

func TestCreatingASessionAddsTheOwnerAsAnAcceptedParticipant(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")

	title, location := "  Leg day ", "   "
	session, err := actions.CreateSession(client.Context(), ruta.ID, actions.SessionFields{
		Title: &title, Location: &location, ScheduledAt: time.Now().Add(time.Hour),
	}, models.SessionPlanned)
	if err != nil {
		t.Fatal(err)
	}

	if *session.Title != "Leg day" || session.Location != nil || session.Status != models.SessionPlanned || session.StartedAt != nil {
		t.Fatalf("session = %+v", session)
	}
	client.AssertDatabaseHas("session_participants", db.Values{
		"session_id": session.ID, "user_id": ruta.ID, "role": "owner", "invite_status": "accepted", "invited_by": nil,
	})
	participants := findSession(t, client, ruta, session.ID).Participants
	if len(participants) != 1 || participants[0].Role != models.RoleOwner || participants[0].RespondedAt == nil {
		t.Fatalf("participants = %+v", participants)
	}
	if !isSessionMember(t, client, session, ruta) {
		t.Error("the owner should be a member")
	}

	// The database adds the owner whoever inserts the session.
	sessionID, err := db.SelectOne[uuid.UUID](client.Context(), `insert into gym_sessions (id, owner_id, scheduled_at, created_at, updated_at)
		values (gen_random_uuid(), ?, now(), now(), now()) returning id`, ruta.ID)
	if err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseHas("session_participants", db.Values{"session_id": sessionID, "user_id": ruta.ID, "role": "owner"})
}

func TestStartingASessionRightAwaySetsStartedAt(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")

	session := createSession(t, client, ruta, models.SessionActive)

	if session.StartedAt == nil || session.CompletedAt != nil {
		t.Fatalf("session = %+v", session)
	}

	_, err := actions.CreateSession(client.Context(), ruta.ID, actions.SessionFields{ScheduledAt: time.Now()}, models.SessionCompleted)
	assertError(t, err, actions.ErrInvalidSessionTransition)
}

func TestOnlyBuddiesCanBeInvited(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona")
	makeBuddies(t, client, ruta, jonas)
	session := createSession(t, client, ruta, models.SessionPlanned)

	assertError(t, actions.InviteToSession(client.Context(), ruta.ID, session.ID, ona.ID), actions.ErrInviteeNotBuddy)
	assertError(t, actions.InviteToSession(client.Context(), ruta.ID, session.ID, ruta.ID), actions.ErrInviteeNotBuddy)
	client.AssertDatabaseMissing("session_participants", db.Values{"user_id": ona.ID})

	if err := actions.InviteToSession(client.Context(), ruta.ID, session.ID, jonas.ID); err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseHas("session_participants", db.Values{
		"session_id": session.ID, "user_id": jonas.ID, "role": "participant", "invite_status": "invited",
		"invited_by": ruta.ID, "responded_at": nil,
	})
	// Inviting again changes nothing.
	if err := actions.InviteToSession(client.Context(), ruta.ID, session.ID, jonas.ID); err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseCount("session_participants", 2)
}

func TestOnlyTheOwnerInvites(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona")
	makeBuddies(t, client, ruta, jonas)
	makeBuddies(t, client, jonas, ona)
	session := createSession(t, client, ruta, models.SessionActive)

	// A stranger can't tell the session exists; a member isn't the owner.
	assertError(t, actions.InviteToSession(client.Context(), ona.ID, session.ID, jonas.ID), actions.ErrSessionNotFound)
	joinSession(t, client, session, jonas)
	assertError(t, actions.InviteToSession(client.Context(), jonas.ID, session.ID, ona.ID), actions.ErrNotSessionOwner)

	changeStatus(t, client, ruta, session, models.SessionCompleted)
	makeBuddies(t, client, ruta, ona)
	assertError(t, actions.InviteToSession(client.Context(), ruta.ID, session.ID, ona.ID), actions.ErrSessionClosed)
}

func TestANonMemberCannotSeeASessionOrItsParticipants(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona, petras := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona"), createUser(client, "Petras")
	makeBuddies(t, client, ruta, jonas)
	makeBuddies(t, client, ruta, petras)
	session := createSession(t, client, ruta, models.SessionPlanned)
	if err := actions.InviteToSession(client.Context(), ruta.ID, session.ID, jonas.ID); err != nil {
		t.Fatal(err)
	}
	if err := actions.InviteToSession(client.Context(), ruta.ID, session.ID, petras.ID); err != nil {
		t.Fatal(err)
	}

	_, err := actions.FindSession(client.Context(), ona.ID, session.ID)
	assertError(t, err, actions.ErrSessionNotFound)

	// An invitee sees the session and who is in it, but isn't a member yet.
	invited := findSession(t, client, jonas, session.ID)
	if len(invited.Participants) != 3 || invited.Participants[0].User.DisplayName != "Rūta" || invited.Participants[1].InviteStatus != models.InviteInvited {
		t.Fatalf("participants = %+v", invited.Participants)
	}
	if isSessionMember(t, client, session, jonas) || isSessionMember(t, client, session, ona) {
		t.Error("only accepted participants are members")
	}

	// After declining, the session is out of sight again.
	if err := actions.DeclineSessionInvitation(client.Context(), petras.ID, session.ID); err != nil {
		t.Fatal(err)
	}
	_, err = actions.FindSession(client.Context(), petras.ID, session.ID)
	assertError(t, err, actions.ErrSessionNotFound)
	_, err = actions.FindSession(client.Context(), ona.ID, uuid.New())
	assertError(t, err, actions.ErrSessionNotFound)
}

func TestStatusChangesSetStartedAndCompletedAt(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	makeBuddies(t, client, ruta, jonas)
	session := createSession(t, client, ruta, models.SessionPlanned)
	joinSession(t, client, session, jonas)

	// Any member moves the session along, not only the owner.
	started := changeStatus(t, client, jonas, session, models.SessionActive)
	if started.Status != models.SessionActive || started.StartedAt == nil || started.CompletedAt != nil {
		t.Fatalf("started = %+v", started)
	}

	completed := changeStatus(t, client, jonas, session, models.SessionCompleted)
	if completed.CompletedAt == nil || !completed.StartedAt.Equal(*started.StartedAt) {
		t.Fatalf("completed = %+v", completed)
	}

	// Reopening keeps when the workout started and clears its end.
	reopened := changeStatus(t, client, ruta, session, models.SessionActive)
	if reopened.CompletedAt != nil || !reopened.StartedAt.Equal(*started.StartedAt) {
		t.Fatalf("reopened = %+v", reopened)
	}

	// Asking for the current status again is not an error.
	again := changeStatus(t, client, jonas, session, models.SessionActive)
	if again.Status != models.SessionActive {
		t.Fatalf("again = %+v", again)
	}
}

func TestInvalidStatusTransitionsAreRejected(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	planned := createSession(t, client, ruta, models.SessionPlanned)
	completed := createSession(t, client, ruta, models.SessionActive)
	changeStatus(t, client, ruta, completed, models.SessionCompleted)
	cancelled := createSession(t, client, ruta, models.SessionPlanned)
	changeStatus(t, client, ruta, cancelled, models.SessionCancelled)

	invalid := []struct {
		session models.GymSession
		status  models.SessionStatus
		message string
	}{
		{completed, models.SessionPlanned, "completed → planned"},
		{completed, models.SessionCancelled, "completed → cancelled"},
		{cancelled, models.SessionActive, "cancelled → active"},
		{cancelled, models.SessionPlanned, "cancelled → planned"},
		{planned, models.SessionCompleted, "planned → completed"},
	}
	for _, transition := range invalid {
		_, err := actions.ChangeSessionStatus(client.Context(), ruta.ID, transition.session.ID, transition.status)
		assertError(t, err, actions.ErrInvalidSessionTransition)
		if !strings.Contains(err.Error(), transition.message) {
			t.Errorf("error %q doesn't name %q", err, transition.message)
		}
	}
	client.AssertDatabaseHas("gym_sessions", db.Values{"id": completed.ID, "status": "completed"})
	client.AssertDatabaseHas("gym_sessions", db.Values{"id": cancelled.ID, "status": "cancelled"})

	// The database refuses it whoever writes, with a message that says why.
	_, err := db.Exec(client.Context(), "update gym_sessions set status = 'planned' where id = ?", completed.ID)
	assertSQLState(t, err, "GS001")
	if !strings.Contains(err.Error(), "invalid session status transition: completed → planned") {
		t.Errorf("error = %v", err)
	}
}

func TestASessionCanOnlyBeReopenedInsideTheEditWindow(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	session := createSession(t, client, ruta, models.SessionActive)
	changeStatus(t, client, ruta, session, models.SessionCompleted)

	backdateCompletion(t, client, session, 8)
	_, err := actions.ChangeSessionStatus(client.Context(), ruta.ID, session.ID, models.SessionActive)
	assertError(t, err, actions.ErrSessionLocked)

	backdateCompletion(t, client, session, 6)
	changeStatus(t, client, ruta, session, models.SessionActive)
}

// E07-T06: a session takes changes until it is cancelled, or for 7 days after
// it was completed (D7): its details, participants and (E08-T01) logged
// exercises, sets and notes.
func TestASessionIsEditableUntilSevenDaysAfterItsCompletion(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, ona := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona")
	makeBuddies(t, client, jonas, ruta)
	makeBuddies(t, client, jonas, ona)
	session := createSession(t, client, jonas, models.SessionPlanned)
	joinSession(t, client, session, ruta)
	joinSession(t, client, session, ona)
	rename := func(title string) error {
		_, err := actions.UpdateSessionDetails(client.Context(), jonas.ID, session.ID, actions.SessionFields{Title: &title})
		return err
	}

	if !isSessionEditable(t, client, session.ID) {
		t.Fatal("a planned session should be editable")
	}
	changeStatus(t, client, jonas, session, models.SessionActive)
	squat := addSessionExercise(t, client, jonas, session, createExercise(t, client, jonas, "Belt squat", nil).ID)
	changeStatus(t, client, jonas, session, models.SessionCompleted)
	if !isSessionEditable(t, client, session.ID) {
		t.Fatal("a session completed just now should be editable")
	}

	// 6 days after: still editable, details, participants and sets change.
	backdateCompletion(t, client, session, 6)
	if !isSessionEditable(t, client, session.ID) {
		t.Fatal("a session completed 6 days ago should be editable")
	}
	if err := rename("Typo fixed"); err != nil {
		t.Fatal(err)
	}
	if err := actions.RemoveSessionParticipant(client.Context(), jonas.ID, session.ID, ona.ID); err != nil {
		t.Fatal(err)
	}
	forgotten := logSet(t, client, ruta, squat, ruta, "60", 8)
	if _, err := actions.UpdateSet(client.Context(), jonas.ID, forgotten.ID, setValues("62.5", 8)); err != nil {
		t.Fatal(err)
	}

	// 8 days after: locked, nothing changes any more.
	backdateCompletion(t, client, session, 8)
	if isSessionEditable(t, client, session.ID) {
		t.Fatal("a session completed 8 days ago should be locked")
	}
	assertError(t, rename("Too late"), actions.ErrSessionLocked)
	assertError(t, actions.RemoveSessionParticipant(client.Context(), jonas.ID, session.ID, ruta.ID), actions.ErrSessionLocked)
	assertError(t, actions.LeaveSession(client.Context(), ruta.ID, session.ID), actions.ErrSessionLocked)
	_, err := actions.ChangeSessionStatus(client.Context(), ruta.ID, session.ID, models.SessionActive)
	assertError(t, err, actions.ErrSessionLocked)
	_, err = actions.LogSet(client.Context(), ruta.ID, squat.ID, ruta.ID, setValues("60", 8))
	assertError(t, err, actions.ErrSessionLocked)
	_, err = actions.UpdateSet(client.Context(), ruta.ID, forgotten.ID, setValues("65", 8))
	assertError(t, err, actions.ErrSessionLocked)
	client.AssertDatabaseHas("gym_sessions", db.Values{"id": session.ID, "title": "Typo fixed", "status": models.SessionCompleted})
	client.AssertDatabaseCount("session_sets", 1)
	client.AssertDatabaseHas("session_sets", db.Values{"id": forgotten.ID, "weight_kg": 62.5})
	assertInviteStatus(t, client, session, ruta, models.InviteAccepted)
	assertInviteStatus(t, client, session, ona, models.InviteRemoved)
}

func TestACancelledOrUnknownSessionIsNotEditable(t *testing.T) {
	client := tests.New(t)
	jonas := createUser(client, "Jonas")
	session := createSession(t, client, jonas, models.SessionActive)
	changeStatus(t, client, jonas, session, models.SessionCancelled)

	if isSessionEditable(t, client, session.ID) {
		t.Fatal("a cancelled session should not be editable")
	}
	// Cancelled keeps its own error: closed, not locked.
	title := "Too late"
	_, err := actions.UpdateSessionDetails(client.Context(), jonas.ID, session.ID, actions.SessionFields{Title: &title})
	assertError(t, err, actions.ErrSessionClosed)

	if isSessionEditable(t, client, uuid.New()) {
		t.Fatal("an unknown session should not be editable")
	}
}

func TestOnlyTheOwnerCancelsASession(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona")
	makeBuddies(t, client, ruta, jonas)
	makeBuddies(t, client, ruta, ona)
	session := createSession(t, client, ruta, models.SessionActive)
	joinSession(t, client, session, jonas)
	if err := actions.InviteToSession(client.Context(), ruta.ID, session.ID, ona.ID); err != nil {
		t.Fatal(err)
	}

	_, err := actions.ChangeSessionStatus(client.Context(), jonas.ID, session.ID, models.SessionCancelled)
	assertError(t, err, actions.ErrNotSessionOwner)
	// An invitee may look but not change anything.
	_, err = actions.ChangeSessionStatus(client.Context(), ona.ID, session.ID, models.SessionCompleted)
	assertError(t, err, actions.ErrNotSessionMember)

	cancelled := changeStatus(t, client, ruta, session, models.SessionCancelled)
	if cancelled.StartedAt == nil || cancelled.CompletedAt != nil {
		t.Fatalf("cancelled = %+v", cancelled)
	}
	// A cancelled session takes no more joiners.
	assertError(t, actions.AcceptSessionInvitation(client.Context(), ona.ID, session.ID), actions.ErrSessionClosed)
	if err := actions.DeclineSessionInvitation(client.Context(), ona.ID, session.ID); err != nil {
		t.Fatal(err)
	}
}

func TestOnlyTheOwnerEditsTheDetails(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	makeBuddies(t, client, ruta, jonas)
	session := createSession(t, client, ruta, models.SessionPlanned)
	joinSession(t, client, session, jonas)
	location, scheduledAt := " Gym Vilnius ", time.Date(2027, 1, 5, 18, 0, 0, 0, time.UTC)
	fields := actions.SessionFields{Location: &location, ScheduledAt: scheduledAt}

	_, err := actions.UpdateSessionDetails(client.Context(), jonas.ID, session.ID, fields)
	assertError(t, err, actions.ErrNotSessionOwner)

	updated, err := actions.UpdateSessionDetails(client.Context(), ruta.ID, session.ID, fields)
	if err != nil {
		t.Fatal(err)
	}
	if *updated.Location != "Gym Vilnius" || !updated.ScheduledAt.Equal(scheduledAt) {
		t.Fatalf("updated = %+v", updated)
	}

	changeStatus(t, client, ruta, session, models.SessionCancelled)
	_, err = actions.UpdateSessionDetails(client.Context(), ruta.ID, session.ID, fields)
	assertError(t, err, actions.ErrSessionClosed)
}

func TestOnlyTheInviteeAnswersTheirInvitation(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona")
	makeBuddies(t, client, ruta, jonas)
	makeBuddies(t, client, ruta, ona)
	session := createSession(t, client, ruta, models.SessionPlanned)
	for _, invitee := range []models.User{jonas, ona} {
		if err := actions.InviteToSession(client.Context(), ruta.ID, session.ID, invitee.ID); err != nil {
			t.Fatal(err)
		}
	}

	// Nobody answers for someone else: an answer is always about the caller's own invitation.
	assertError(t, actions.AcceptSessionInvitation(client.Context(), ruta.ID, session.ID), actions.ErrInvitationNotFound)
	stranger := createUser(client, "Petras")
	assertError(t, actions.AcceptSessionInvitation(client.Context(), stranger.ID, session.ID), actions.ErrSessionNotFound)
	assertInviteStatus(t, client, session, jonas, models.InviteInvited)

	if err := actions.AcceptSessionInvitation(client.Context(), jonas.ID, session.ID); err != nil {
		t.Fatal(err)
	}
	if err := actions.DeclineSessionInvitation(client.Context(), ona.ID, session.ID); err != nil {
		t.Fatal(err)
	}
	assertInviteStatus(t, client, session, jonas, models.InviteAccepted)
	assertInviteStatus(t, client, session, ona, models.InviteDeclined)
	client.AssertDatabaseMissing("session_participants", db.Values{"user_id": ona.ID, "responded_at": nil})
	if !isSessionMember(t, client, session, jonas) {
		t.Error("an accepted invitee should be a member")
	}

	// An answer is final until the owner invites again.
	assertError(t, actions.DeclineSessionInvitation(client.Context(), jonas.ID, session.ID), actions.ErrInvitationNotFound)
	_, err := db.Exec(client.Context(), "update session_participants set invite_status = 'accepted' where session_id = ? and user_id = ?", session.ID, ona.ID)
	assertSQLState(t, err, "GS003")
	if err := actions.InviteToSession(client.Context(), ruta.ID, session.ID, ona.ID); err != nil {
		t.Fatal(err)
	}
	assertInviteStatus(t, client, session, ona, models.InviteInvited)
}

func TestOnlyTheOwnerRemovesAParticipant(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona")
	makeBuddies(t, client, ruta, jonas)
	makeBuddies(t, client, ruta, ona)
	session := createSession(t, client, ruta, models.SessionActive)
	joinSession(t, client, session, jonas)
	joinSession(t, client, session, ona)

	assertError(t, actions.RemoveSessionParticipant(client.Context(), jonas.ID, session.ID, ona.ID), actions.ErrNotSessionOwner)
	assertError(t, actions.RemoveSessionParticipant(client.Context(), ruta.ID, session.ID, ruta.ID), actions.ErrOwnerCannotLeave)
	assertInviteStatus(t, client, session, ona, models.InviteAccepted)

	if err := actions.RemoveSessionParticipant(client.Context(), ruta.ID, session.ID, ona.ID); err != nil {
		t.Fatal(err)
	}
	assertInviteStatus(t, client, session, ona, models.InviteRemoved)
	_, err := actions.FindSession(client.Context(), ona.ID, session.ID)
	assertError(t, err, actions.ErrSessionNotFound)
	assertError(t, actions.RemoveSessionParticipant(client.Context(), ruta.ID, session.ID, ona.ID), actions.ErrParticipantNotFound)

	// The owner's own row never changes, whoever writes.
	_, err = db.Exec(client.Context(), "update session_participants set invite_status = 'removed' where session_id = ? and user_id = ?", session.ID, ruta.ID)
	assertSQLState(t, err, "GS003")
}

func TestLeavingASession(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona")
	makeBuddies(t, client, ruta, jonas)
	makeBuddies(t, client, ruta, ona)
	session := createSession(t, client, ruta, models.SessionActive)
	joinSession(t, client, session, jonas)
	if err := actions.InviteToSession(client.Context(), ruta.ID, session.ID, ona.ID); err != nil {
		t.Fatal(err)
	}

	assertError(t, actions.LeaveSession(client.Context(), ruta.ID, session.ID), actions.ErrOwnerCannotLeave)
	assertError(t, actions.LeaveSession(client.Context(), ona.ID, session.ID), actions.ErrNotSessionMember)

	if err := actions.LeaveSession(client.Context(), jonas.ID, session.ID); err != nil {
		t.Fatal(err)
	}
	assertInviteStatus(t, client, session, jonas, models.InviteLeft)
	_, err := actions.FindSession(client.Context(), jonas.ID, session.ID)
	assertError(t, err, actions.ErrSessionNotFound)
}

// E05-T04's deferred criterion: removing a buddy leaves past shared sessions
// and what both logged in them (E08-T01) as they were for both users.
func TestRemovingABuddyKeepsSharedSessions(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	makeBuddies(t, client, ruta, jonas)
	session := createSession(t, client, ruta, models.SessionActive)
	joinSession(t, client, session, jonas)
	squat := addSessionExercise(t, client, ruta, session, createExercise(t, client, ruta, "Belt squat", nil).ID)
	logSet(t, client, ruta, squat, ruta, "60", 8)
	logSet(t, client, ruta, squat, jonas, "80", 6)
	changeStatus(t, client, jonas, session, models.SessionCompleted)
	before := findSession(t, client, ruta, session.ID)
	setsBefore := loggedSets(t, client, ruta, session)

	connectionID, err := db.SelectOne[string](client.Context(), "select id::text from buddy_connections")
	if err != nil {
		t.Fatal(err)
	}
	if err := actions.RemoveBuddy(client.Context(), ruta.ID, connectionID); err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseEmpty("buddy_connections")

	for _, user := range []models.User{ruta, jonas} {
		after := findSession(t, client, user, session.ID)
		if after.Status != models.SessionCompleted || len(after.Participants) != len(before.Participants) {
			t.Fatalf("%s sees %+v", user.Name, after)
		}
		for i, participant := range after.Participants {
			was := before.Participants[i]
			isUnchanged := participant.User.ID == was.User.ID && participant.Role == was.Role &&
				participant.InviteStatus == was.InviteStatus && participant.RespondedAt.Equal(*was.RespondedAt)
			if !isUnchanged {
				t.Errorf("%s sees participant %+v, was %+v", user.Name, participant, was)
			}
		}
		if !isSessionMember(t, client, session, user) {
			t.Errorf("%s should still be a member", user.Name)
		}
		if sets := loggedSets(t, client, user, session); len(sets) != 2 || !slices.Equal(sets, setsBefore) {
			t.Errorf("%s sees the sets %q, was %q", user.Name, sets, setsBefore)
		}
	}
	// Inside the edit window they still log for each other: buddies aren't checked.
	logSet(t, client, jonas, squat, ruta, "60", 7)
}

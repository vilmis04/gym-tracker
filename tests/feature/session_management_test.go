package feature_test

import (
	"strings"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/actions"
	"app/models"
	"app/tests"
)

// Managing a session from its page (E07-T05): PATCH /actions/sessions/{id}
// (edit details), POST …/status (start, complete, reopen, cancel), POST
// …/participants (invite more) and DELETE …/participants/{user} (remove).

func sessionActionPath(session models.GymSession, rest string) string {
	return "/actions/sessions/" + session.ID.String() + rest
}

func setSessionStatus(client *laraveltest.Client, user models.User, session models.GymSession, status models.SessionStatus) *webtest.Response {
	return client.ActingAs(&user).PostJSON(sessionActionPath(session, "/status"), map[string]any{"status": status})
}

func editSessionDetails(client *laraveltest.Client, user models.User, session models.GymSession, body map[string]any) *webtest.Response {
	return client.ActingAs(&user).PatchJSON(sessionActionPath(session, ""), body)
}

func inviteBuddies(client *laraveltest.Client, user models.User, session models.GymSession, buddies ...models.User) *webtest.Response {
	ids := make([]string, 0, len(buddies))
	for _, buddy := range buddies {
		ids = append(ids, formatUserID(buddy))
	}

	return client.ActingAs(&user).PostJSON(sessionActionPath(session, "/participants"), map[string]any{"buddyIds": ids})
}

func removeParticipant(client *laraveltest.Client, user models.User, session models.GymSession, participant models.User) *webtest.Response {
	return client.ActingAs(&user).DeleteJSON(sessionActionPath(session, "/participants/"+formatUserID(participant)))
}

func sessionStatus(t *testing.T, client *laraveltest.Client, session models.GymSession) models.SessionStatus {
	t.Helper()

	status, err := db.SelectOne[string](client.Context(), "select status from gym_sessions where id = ?", session.ID)
	if err != nil {
		t.Fatal(err)
	}

	return models.SessionStatus(status)
}

func TestOnlyTheOwnerEditsInvitesRemovesAndCancels(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, ona := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona")
	makeBuddies(t, client, jonas, ruta)
	makeBuddies(t, client, jonas, ona)
	makeBuddies(t, client, ruta, ona)
	session := planSession(t, client, jonas, time.Now().Add(24*time.Hour))
	joinSession(t, client, session, ruta)

	// A participant gets none of the owner's actions…
	editSessionDetails(client, ruta, session, map[string]any{"title": "Mine"}).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	inviteBuddies(client, ruta, session, ona).AssertJSONPath("error", "FORBIDDEN")
	removeParticipant(client, ruta, session, jonas).AssertJSONPath("error", "FORBIDDEN")
	setSessionStatus(client, ruta, session, models.SessionCancelled).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	// …nor the data the owner's sheets load.
	sessionPage(client, ruta, session).AssertPropMissing("buddies").AssertPropMissing("recentLocations")
	if got := sessionStatus(t, client, session); got != models.SessionPlanned {
		t.Fatalf("status = %s, want planned", got)
	}

	// The owner edits the details: a blank title clears it, a new time
	// must be in the future.
	nextWeek := time.Now().Add(7 * 24 * time.Hour).UTC().Truncate(time.Second)
	editSessionDetails(client, jonas, session, map[string]any{
		"title": "  Leg day ", "location": "Home gym", "scheduledAt": nextWeek,
	}).AssertOK().AssertJSONPath("ok", true)
	sessionPage(client, jonas, session).
		AssertProp("session.title", "Leg day").
		AssertProp("session.location", "Home gym").
		AssertProp("session.scheduledAt", nextWeek.Format(time.RFC3339))
	editSessionDetails(client, jonas, session, map[string]any{"title": "Leg day", "scheduledAt": time.Now().Add(-time.Hour)}).
		AssertStatus(422).AssertJSONPath("error", "VALIDATION")
	editSessionDetails(client, jonas, session, map[string]any{"title": "", "location": nil}).AssertOK()
	sessionPage(client, jonas, session).
		AssertProp("session.title", nil).
		AssertProp("session.location", nil).
		AssertProp("session.scheduledAt", nextWeek.Format(time.RFC3339))

	// Invites more buddies; the owner's sheets load the buddies and recent
	// locations only when they ask for them.
	page := sessionPage(client, jonas, session).AssertPropMissing("buddies").AssertPropMissing("recentLocations")
	reloaded := page.ReloadOnly("buddies", "recentLocations").AssertProp("recentLocations", []any{})
	if got := reloaded.Prop[[]map[string]any]("buddies"); len(got) != 2 {
		t.Errorf("buddies = %+v, want ruta and ona", got)
	}
	inviteBuddies(client, jonas, session, ona).AssertOK()
	assertInviteStatus(t, client, session, ona, models.InviteInvited)

	// Removes a participant, and cancels.
	removeParticipant(client, jonas, session, ruta).AssertOK().AssertJSONPath("ok", true)
	setSessionStatus(client, jonas, session, models.SessionCancelled).AssertOK()
	if got := sessionStatus(t, client, session); got != models.SessionCancelled {
		t.Fatalf("status = %s, want cancelled", got)
	}
}

func TestRemovingAParticipantRevokesTheirAccess(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, ona, stranger := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona"), createUser(client, "Petras")
	makeBuddies(t, client, jonas, ruta)
	makeBuddies(t, client, jonas, ona)
	session := createSession(t, client, jonas, models.SessionActive)
	joinSession(t, client, session, ruta)
	invite(t, client, session, ona)
	squat := addSessionExercise(t, client, jonas, session, createExercise(t, client, jonas, "Belt squat", nil).ID)
	rutasSet := logSet(t, client, jonas, squat, ruta, "60", 8)
	logSet(t, client, jonas, squat, jonas, "100", 5)

	removeParticipant(client, jonas, session, ruta).AssertOK()

	// Gone for her: no page, not in Upcoming, no more logging
	// (is_session_member). Only her participant row changes: nothing she logged is
	// deleted, so her sets stay in her own history, hidden from the session's
	// log for the others (Q4).
	sessionPage(client, ruta, session).AssertNotFound()
	if got := sessionRowIDs(sessionsPage(client, ruta, nil).Prop[[]sessionRow]("upcoming")); len(got) != 0 {
		t.Errorf("upcoming = %q, want nothing", got)
	}
	if isSessionMember(t, client, session, ruta) {
		t.Error("ruta is still a member after removal")
	}
	_, err := actions.LogSet(client.Context(), ruta.ID, squat.ID, ruta.ID, setValues("60", 8))
	assertError(t, err, actions.ErrSessionNotFound)
	assertError(t, actions.DeleteSet(client.Context(), jonas.ID, rutasSet.ID), actions.ErrParticipantNotMember)
	client.AssertDatabaseHas("session_sets", db.Values{"id": rutasSet.ID, "user_id": ruta.ID})
	if sets := loggedSets(t, client, jonas, session); len(sets) != 1 {
		t.Errorf("jonas sees %q, want only his own set", sets)
	}
	setSessionStatus(client, ruta, session, models.SessionCompleted).AssertJSONPath("error", "NOT_FOUND")
	sessionPage(client, jonas, session).AssertProp("session.participants.1.inviteStatus", "removed")

	// Removing an invitee withdraws the invitation.
	removeParticipant(client, jonas, session, ona).AssertOK()
	if got := sessionsPage(client, ona, nil).Prop[[]sessionRow]("invitations"); len(got) != 0 {
		t.Errorf("ona's invitations = %+v, want none", got)
	}

	// Only someone in or invited can be removed, never the owner.
	removeParticipant(client, jonas, session, ruta).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	removeParticipant(client, jonas, session, stranger).AssertJSONPath("error", "NOT_FOUND")
	removeParticipant(client, jonas, session, jonas).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	client.ActingAs(&jonas).DeleteJSON(sessionActionPath(session, "/participants/abc")).AssertNotFound()

	// The owner can invite her back.
	inviteBuddies(client, jonas, session, ruta).AssertOK()
	assertInviteStatus(t, client, session, ruta, models.InviteInvited)
}

func TestAnyParticipantStartsCompletesAndReopens(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, ona := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona")
	makeBuddies(t, client, jonas, ruta)
	makeBuddies(t, client, jonas, ona)
	session := planSession(t, client, jonas, time.Now().Add(time.Hour))
	joinSession(t, client, session, ruta)
	invite(t, client, session, ona)

	// An invitee only looks.
	setSessionStatus(client, ona, session, models.SessionActive).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")

	setSessionStatus(client, ruta, session, models.SessionActive).AssertOK().AssertJSONPath("ok", true)
	// Pressing Start again (or together) changes nothing.
	setSessionStatus(client, jonas, session, models.SessionActive).AssertOK()
	// The owner sees the change on the next visit (live updates: E08-T07).
	sessionPage(client, jonas, session).AssertProp("session.status", "active").AssertProp("canReopen", false)

	setSessionStatus(client, ruta, session, models.SessionCompleted).AssertOK()
	sessionPage(client, jonas, session).AssertProp("session.status", "completed").AssertProp("canReopen", true)

	setSessionStatus(client, jonas, session, models.SessionActive).AssertOK()
	sessionPage(client, ruta, session).AssertProp("session.status", "active")

	// Not every change is allowed: cancelling a completed session, or
	// anything but active / completed / cancelled.
	setSessionStatus(client, ruta, session, models.SessionCompleted).AssertOK()
	setSessionStatus(client, jonas, session, models.SessionCancelled).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	setSessionStatus(client, jonas, session, models.SessionPlanned).AssertStatus(422).AssertJSONPath("error", "VALIDATION")
	client.ActingAs(&jonas).PostJSON(sessionActionPath(session, "/status"), map[string]any{"status": "done"}).AssertJSONPath("error", "VALIDATION")
	client.NewBrowser().PostJSON(sessionActionPath(session, "/status"), map[string]any{"status": "active"}).AssertStatus(401)
}

func TestReopeningIsOfferedOnlyInsideTheEditWindow(t *testing.T) {
	client := tests.New(t)
	jonas := createUser(client, "Jonas")
	session := changeStatus(t, client, jonas, createSession(t, client, jonas, models.SessionActive), models.SessionCompleted)

	backdateCompletion(t, client, session, 6)
	sessionPage(client, jonas, session).AssertProp("canReopen", true).AssertProp("isLocked", false)

	backdateCompletion(t, client, session, 8)
	sessionPage(client, jonas, session).AssertProp("canReopen", false).AssertProp("isLocked", true)
	// A reopen that comes too late.
	setSessionStatus(client, jonas, session, models.SessionActive).AssertStatus(423).AssertJSONPath("error", "LOCKED")
	if got := sessionStatus(t, client, session); got != models.SessionCompleted {
		t.Fatalf("status = %s, want completed", got)
	}
}

// E07-T06: past the edit window every write answers LOCKED (the UI says
// "This session is locked for editing"); inside it they work.
func TestALockedSessionAnswersLockedToEveryWrite(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, ona := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona")
	makeBuddies(t, client, jonas, ruta)
	makeBuddies(t, client, jonas, ona)
	session := createSession(t, client, jonas, models.SessionActive)
	joinSession(t, client, session, ruta)
	joinSession(t, client, session, ona)
	changeStatus(t, client, jonas, session, models.SessionCompleted)

	backdateCompletion(t, client, session, 6)
	sessionPage(client, ruta, session).AssertProp("isLocked", false)
	editSessionDetails(client, jonas, session, map[string]any{"title": "Push day"}).AssertOK()

	backdateCompletion(t, client, session, 8)
	sessionPage(client, ruta, session).AssertProp("isLocked", true).AssertProp("canReopen", false)
	editSessionDetails(client, jonas, session, map[string]any{"title": "Pull day"}).AssertStatus(423).AssertJSONPath("error", "LOCKED")
	removeParticipant(client, jonas, session, ona).AssertStatus(423).AssertJSONPath("error", "LOCKED")
	changeParticipation(client, ruta, session, "leave").AssertStatus(423).AssertJSONPath("error", "LOCKED")
	setSessionStatus(client, ruta, session, models.SessionActive).AssertStatus(423).AssertJSONPath("error", "LOCKED")
	// Invites only ever go to planned or active sessions.
	inviteBuddies(client, jonas, session, ona).AssertStatus(409).AssertJSONPath("error", "CONFLICT")

	sessionPage(client, jonas, session).
		AssertProp("session.title", "Push day").
		AssertProp("session.status", "completed")
	assertInviteStatus(t, client, session, ruta, models.InviteAccepted)
	assertInviteStatus(t, client, session, ona, models.InviteAccepted)
}

func TestACancelledSessionTakesNoMoreChanges(t *testing.T) {
	client := tests.New(t)
	jonas, ruta := createUser(client, "Jonas"), createUser(client, "Rūta")
	makeBuddies(t, client, jonas, ruta)
	session := createSession(t, client, jonas, models.SessionActive)
	setSessionStatus(client, jonas, session, models.SessionCancelled).AssertOK()

	sessionPage(client, jonas, session).AssertProp("session.status", "cancelled").AssertProp("canReopen", false).AssertProp("isLocked", false)
	editSessionDetails(client, jonas, session, map[string]any{"title": "Too late"}).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	inviteBuddies(client, jonas, session, ruta).AssertJSONPath("error", "CONFLICT")
	setSessionStatus(client, jonas, session, models.SessionActive).AssertJSONPath("error", "CONFLICT")
}

func TestOnlyAPlannedSessionMovesToAnotherTime(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, stranger := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Petras")
	makeBuddies(t, client, jonas, ruta)
	session := createSession(t, client, jonas, models.SessionActive)

	editSessionDetails(client, jonas, session, map[string]any{"scheduledAt": time.Now().Add(time.Hour)}).
		AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	// Without a time the title and location still change.
	editSessionDetails(client, jonas, session, map[string]any{"location": "Gym"}).AssertOK()
	sessionPage(client, jonas, session).AssertProp("session.location", "Gym")

	// Limits as the new session form's, and buddies only.
	editSessionDetails(client, jonas, session, map[string]any{"title": strings.Repeat("a", 81)}).AssertJSONPath("error", "VALIDATION")
	inviteBuddies(client, jonas, session).AssertJSONPath("error", "VALIDATION")
	inviteBuddies(client, jonas, session, stranger).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	// All or nothing: the buddy beside the stranger isn't invited either.
	inviteBuddies(client, jonas, session, ruta, stranger).AssertJSONPath("error", "FORBIDDEN")
	client.AssertDatabaseMissing("session_participants", db.Values{"session_id": session.ID, "user_id": ruta.ID})
}

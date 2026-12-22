package feature_test

import (
	"slices"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// Answering an invitation and leaving a session (E07-T04):
// POST /actions/sessions/{session}/accept | decline | leave.

func participationPath(session models.GymSession, change string) string {
	return "/actions/sessions/" + session.ID.String() + "/" + change
}

func changeParticipation(client *laraveltest.Client, user models.User, session models.GymSession, change string) *webtest.Response {
	return client.ActingAs(&user).PostJSON(participationPath(session, change), nil)
}

func sessionPage(client *laraveltest.Client, user models.User, session models.GymSession) *webtest.Response {
	return client.ActingAs(&user).Get("/en/sessions/" + session.ID.String())
}

func TestAcceptingAnInvitationAddsTheSessionToUpcoming(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, stranger := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Petras")
	makeBuddies(t, client, jonas, ruta)
	session := planSession(t, client, jonas, time.Now().Add(24*time.Hour))
	invite(t, client, session, ruta)

	// The invitee's read-only preview, before answering.
	sessionPage(client, ruta, session).AssertOK().
		AssertProp("isOwner", false).
		AssertProp("inviteStatus", "invited")

	changeParticipation(client, ruta, session, "accept").AssertOK().AssertJSONPath("ok", true)

	page := sessionsPage(client, ruta, nil)
	if got := sessionRowIDs(page.Prop[[]sessionRow]("upcoming")); !slices.Contains(got, session.ID.String()) {
		t.Errorf("upcoming = %q, want the accepted session", got)
	}
	if got := page.Prop[[]sessionRow]("invitations"); len(got) != 0 {
		t.Errorf("invitations = %+v, want none", got)
	}
	// Logging sets (E08) is for members: is_session_member decides.
	if !isSessionMember(t, client, session, ruta) {
		t.Error("ruta is not a member after accepting")
	}
	sessionPage(client, ruta, session).AssertOK().AssertProp("inviteStatus", "accepted")
	sessionPage(client, jonas, session).AssertProp("session.participants.1.inviteStatus", "accepted")

	// Only an open invitation can be answered, and only by the invitee.
	changeParticipation(client, ruta, session, "accept").AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	changeParticipation(client, ruta, session, "decline").AssertJSONPath("error", "NOT_FOUND")
	changeParticipation(client, jonas, session, "accept").AssertJSONPath("error", "NOT_FOUND")
	changeParticipation(client, stranger, session, "accept").AssertJSONPath("error", "NOT_FOUND")
	client.ActingAs(&ruta).PostJSON("/actions/sessions/"+uuid.New().String()+"/accept", nil).AssertJSONPath("error", "NOT_FOUND")
	client.NewBrowser().PostJSON(participationPath(session, "accept"), nil).AssertStatus(401)
}

func TestAnInvitationToAClosedSessionCanOnlyBeDeclined(t *testing.T) {
	client := tests.New(t)
	jonas, ruta := createUser(client, "Jonas"), createUser(client, "Rūta")
	makeBuddies(t, client, jonas, ruta)
	session := planSession(t, client, jonas, time.Now().Add(24*time.Hour))
	invite(t, client, session, ruta)
	changeStatus(t, client, jonas, session, models.SessionCancelled)

	changeParticipation(client, ruta, session, "accept").AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	if isSessionMember(t, client, session, ruta) {
		t.Error("ruta joined a cancelled session")
	}
	changeParticipation(client, ruta, session, "decline").AssertOK()
}

func TestDecliningAnInvitationHidesItAndTellsTheOwner(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, ona := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona")
	makeBuddies(t, client, jonas, ruta)
	makeBuddies(t, client, jonas, ona)
	session := planSession(t, client, jonas, time.Now().Add(24*time.Hour))
	invite(t, client, session, ruta)
	joinSession(t, client, session, ona)

	changeParticipation(client, ruta, session, "decline").AssertOK().AssertJSONPath("ok", true)

	// Gone for the invitee: no invitation, no session page.
	if got := sessionsPage(client, ruta, nil).Prop[[]sessionRow]("invitations"); len(got) != 0 {
		t.Errorf("invitations = %+v, want none", got)
	}
	sessionPage(client, ruta, session).AssertNotFound()
	assertInviteStatus(t, client, session, ruta, models.InviteDeclined)

	// The owner sees "Declined"; the other participants see only who is in
	// or still invited.
	sessionPage(client, jonas, session).AssertOK().
		AssertProp("session.participants.1.user.id", formatUserID(ruta)).
		AssertProp("session.participants.1.inviteStatus", "declined").
		AssertProp("session.participants.2.user.id", formatUserID(ona))
	onaView := sessionPage(client, ona, session).AssertOK().
		AssertProp("inviteStatus", "accepted").
		AssertProp("session.participants.1.user.id", formatUserID(ona)).
		Prop[[]map[string]any]("session.participants")
	if len(onaView) != 2 {
		t.Errorf("ona sees %d participants, want the owner and herself", len(onaView))
	}
}

func TestLeavingASessionTakesItAwayFromTheParticipant(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, ona := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona")
	makeBuddies(t, client, jonas, ruta)
	makeBuddies(t, client, jonas, ona)
	session := createSession(t, client, jonas, models.SessionActive)
	joinSession(t, client, session, ruta)
	invite(t, client, session, ona)

	squat := addSessionExercise(t, client, ruta, session, createExercise(t, client, ruta, "Belt squat", nil).ID)
	rutasSet := logSet(t, client, ruta, squat, ruta, "60", 8)

	// Someone only invited declines instead.
	changeParticipation(client, ona, session, "leave").AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")

	changeParticipation(client, ruta, session, "leave").AssertOK().AssertJSONPath("ok", true)

	sessionPage(client, ruta, session).AssertNotFound()
	if got := sessionRowIDs(sessionsPage(client, ruta, nil).Prop[[]sessionRow]("upcoming")); slices.Contains(got, session.ID.String()) {
		t.Errorf("upcoming = %q, still has the session left", got)
	}
	// Not a member any more: nobody logs for her, and her logged sets stay
	// hers as they were (her history reads them by user), out of the
	// session's log for the others.
	if isSessionMember(t, client, session, ruta) {
		t.Error("ruta is still a member after leaving")
	}
	_, err := actions.LogSet(client.Context(), jonas.ID, squat.ID, ruta.ID, setValues("60", 8))
	assertError(t, err, actions.ErrParticipantNotMember)
	_, err = actions.UpdateSet(client.Context(), jonas.ID, rutasSet.ID, setValues("20", 8))
	assertError(t, err, actions.ErrParticipantNotMember)
	_, err = actions.ListSessionLog(client.Context(), ruta.ID, session.ID)
	assertError(t, err, actions.ErrSessionNotFound)
	client.AssertDatabaseHas("session_sets", db.Values{"id": rutasSet.ID, "user_id": ruta.ID, "weight_kg": 60})
	client.AssertDatabaseHas("exercise_usage", db.Values{"user_id": ruta.ID, "exercise_id": squat.ExerciseID})
	if sets := loggedSets(t, client, jonas, session); len(sets) != 0 {
		t.Errorf("jonas sees %q, want none of hers", sets)
	}
	sessionPage(client, jonas, session).AssertProp("session.participants.1.inviteStatus", "left")
	changeParticipation(client, ruta, session, "leave").AssertJSONPath("error", "NOT_FOUND")
}

func TestTheOwnerCannotLeaveTheirSession(t *testing.T) {
	client := tests.New(t)
	jonas := createUser(client, "Jonas")
	session := createSession(t, client, jonas, models.SessionActive)

	changeParticipation(client, jonas, session, "leave").AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	if !isSessionMember(t, client, session, jonas) {
		t.Fatal("the owner left their session")
	}
	sessionPage(client, jonas, session).AssertOK().
		AssertProp("isOwner", true).
		AssertProp("inviteStatus", "accepted")

	// They cancel it instead (E07-T05's menu).
	changeStatus(t, client, jonas, session, models.SessionCancelled)
}

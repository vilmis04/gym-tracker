package feature_test

import (
	"slices"
	"strings"
	"testing"

	"go.laravel.com/broadcasttest"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"
	"uuid"

	"app/events"
	"app/models"
	"app/tests"
)

// Realtime sync of a session (E08-T07): every write of a session, its
// participants and what they log broadcasts events.SessionChanged to the
// session's presence channel once it commits, and only accepted members may
// subscribe to it (POST /broadcasting/auth).

// describeSessionChanges lists the recorded SessionChanged broadcasts as
// "sets by Rūta for Jonas (2 sets)", each checked to go to the session's
// channel; names maps user ids to names.
func describeSessionChanges(t *testing.T, broadcasts *broadcasttest.Fake, session models.GymSession, names map[string]string) []string {
	t.Helper()

	described := []string{}
	for _, recorded := range broadcasts.Broadcasted[events.SessionChanged]() {
		if !slices.Equal(recorded.Channels, events.SessionChanged{SessionID: session.ID.String()}.BroadcastOn()) {
			t.Errorf("a change went to %v", recorded.Channels)
		}
		changed, err := recorded.JSON[events.SessionChanged]()
		if err != nil {
			t.Fatal(err)
		}
		if changed.SessionID != session.ID.String() {
			t.Errorf("a change of session %s, want %s", changed.SessionID, session.ID)
		}
		description := string(changed.Change) + " by " + describeActor(changed.ActorID, names)
		if changed.ParticipantID != nil {
			description += " for " + names[*changed.ParticipantID]
		}
		if len(changed.SetIDs) > 0 {
			description += " (" + strings.Repeat("set ", len(changed.SetIDs)) + ")"
		}
		described = append(described, description)
	}

	return described
}

func describeActor(actorID *string, names map[string]string) string {
	if actorID == nil {
		return "nobody"
	}

	return names[*actorID]
}

func userNames(users ...models.User) map[string]string {
	names := make(map[string]string, len(users))
	for _, user := range users {
		names[formatUserID(user)] = user.Name
	}

	return names
}

func authorizeChannel(client *laraveltest.Client, user *models.User, channel string) *webtest.Response {
	body := map[string]any{"socket_id": "1234.5678", "channel_name": channel}
	if user == nil {
		return client.PostJSON("/broadcasting/auth", body)
	}

	return client.ActingAs(user).PostJSON("/broadcasting/auth", body)
}

func sessionChannelName(sessionID string) string {
	return events.SessionChannel(sessionID).String()
}

func TestEveryLoggingWriteBroadcastsTheChangeToTheSession(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	broadcasts := broadcasttest.New(client)
	bench := createExercise(t, client, jonas, "Bench press", nil)

	added := addExerciseToSession(client, ruta, logging.session, bench.ID.String()).AssertOK().JSON[struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}]().Data.ID
	addedID := uuid.MustParse(added)
	setID := uuid.New().String()
	logSetOverHTTP(client, ruta, logging.exercise.ID, newSet(jonas, "100", 5, setID)).AssertOK()
	logSetsOverHTTP(client, jonas, addedID, ruta, []map[string]any{batchSet("40", 8), batchSet("40", 8)}).AssertOK()
	updateSetOverHTTP(client, jonas, setID, "102.5", 5).AssertOK()
	deleteSetOverHTTP(client, ruta, setID).AssertOK()
	saveNoteOverHTTP(client, jonas, addedID, formatUserID(ruta), map[string]any{"note": "Seat 4"}).AssertOK()
	saveNoteOverHTTP(client, ruta, addedID, formatUserID(ruta), map[string]any{"note": " "}).AssertOK()
	moveSessionExercise(client, jonas, addedID, 1).AssertOK()
	// Already first: nothing changes, nothing to tell.
	moveSessionExercise(client, jonas, addedID, 1).AssertOK()
	removeSessionExercise(client, ruta, logging.exercise.ID).AssertOK()

	got := describeSessionChanges(t, broadcasts, logging.session, userNames(jonas, ruta))
	want := []string{
		"exercises by Rūta",
		"sets by Rūta for Jonas (set )",
		"sets by Jonas for Rūta (set set )",
		"sets by Jonas for Jonas (set )",
		"sets by Rūta for Jonas (set )",
		"notes by Jonas for Rūta",
		"notes by Rūta for Rūta",
		"exercises by Jonas",
		"exercises by Rūta",
	}
	if !slices.Equal(got, want) {
		t.Errorf("broadcast %q, want %q", got, want)
	}

	// Each change names its exercise, and a set change the client's set ids,
	// so a device can tell its own sets.
	broadcasts.AssertBroadcasted(func(changed events.SessionChanged, _ broadcasttest.Broadcast) bool {
		return changed.Change == events.SessionSetsChanged &&
			slices.Equal(changed.SetIDs, []string{setID}) &&
			changed.SessionExerciseID != nil && *changed.SessionExerciseID == logging.exercise.ID.String()
	})
	broadcasts.AssertBroadcasted(func(changed events.SessionChanged, _ broadcasttest.Broadcast) bool {
		return changed.Change == events.SessionExercisesChanged &&
			changed.SessionExerciseID != nil && *changed.SessionExerciseID == added
	})
}

func TestSessionAndParticipantChangesBroadcastToTheSession(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, ona := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona")
	makeBuddies(t, client, jonas, ruta)
	makeBuddies(t, client, jonas, ona)
	session := createSession(t, client, jonas, models.SessionActive)
	broadcasts := broadcasttest.New(client)

	inviteBuddies(client, jonas, session, ruta, ona).AssertOK()
	// Already invited: no change.
	inviteBuddies(client, jonas, session, ruta).AssertOK()
	changeParticipation(client, ruta, session, "accept").AssertOK()
	changeParticipation(client, ona, session, "decline").AssertOK()
	editSessionDetails(client, jonas, session, map[string]any{"title": "Legs", "location": "Gym"}).AssertOK()
	setSessionStatus(client, ruta, session, models.SessionCompleted).AssertOK()
	// Completed already: no change.
	setSessionStatus(client, jonas, session, models.SessionCompleted).AssertOK()
	setSessionStatus(client, jonas, session, models.SessionActive).AssertOK()
	changeParticipation(client, ruta, session, "leave").AssertOK()
	inviteBuddies(client, jonas, session, ruta).AssertOK()
	removeParticipant(client, jonas, session, ruta).AssertOK()

	got := describeSessionChanges(t, broadcasts, session, userNames(jonas, ruta, ona))
	want := []string{
		"participants by Jonas for Rūta",
		"participants by Jonas for Ona",
		"participants by Rūta for Rūta",
		"participants by Ona for Ona",
		"session by Jonas",
		"session by Rūta",
		"session by Jonas",
		"participants by Rūta for Rūta",
		"participants by Jonas for Rūta",
		"participants by Jonas for Rūta",
	}
	if !slices.Equal(got, want) {
		t.Errorf("broadcast %q, want %q", got, want)
	}
}

func TestARefusedWriteBroadcastsNothing(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona, petras := logging.jonas, logging.ruta, logging.ona, logging.petras
	broadcasts := broadcasttest.New(client)

	// Outsiders and invitees can't log; a set for an invitee is refused.
	logSetOverHTTP(client, petras, logging.exercise.ID, newSet(jonas, "100", 5, "")).AssertNotFound()
	logSetOverHTTP(client, ona, logging.exercise.ID, newSet(jonas, "100", 5, "")).AssertForbidden()
	logSetOverHTTP(client, ruta, logging.exercise.ID, newSet(ona, "100", 5, "")).AssertConflict()
	// All or none: a batch with an invalid set logs nothing and says nothing.
	logSetsOverHTTP(client, jonas, logging.exercise.ID, ruta, []map[string]any{batchSet("40", 8), batchSet("40", 0)}).AssertUnprocessable()
	setSessionStatus(client, ruta, logging.session, models.SessionCancelled).AssertForbidden()

	broadcasts.AssertNotBroadcasted[events.SessionChanged]()
}

func TestTheTabThatMadeAChangeIsLeftOut(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	broadcasts := broadcasttest.New(client)

	client.WithHeader("X-Socket-ID", "123.456").ActingAs(&logging.ruta).
		PostJSON(sessionExercisePath(logging.exercise.ID, "/sets"), newSet(logging.jonas, "100", 5, "")).AssertOK()
	setSessionStatus(client, logging.jonas, logging.session, models.SessionCompleted).AssertOK()

	recorded := broadcasts.Broadcasted[events.SessionChanged]()
	if len(recorded) != 2 || recorded[0].Socket != "123.456" || recorded[1].Socket != "" {
		t.Errorf("left out the sockets %+v", recorded)
	}
	if !recorded[0].Queued {
		t.Error("a session change was published right away; it goes through the queue")
	}
}

func TestOnlyAcceptedMembersSubscribeToASessionsChanges(t *testing.T) {
	// Only Reverb signs subscriptions: with any other connection every
	// private channel is refused.
	client := tests.New(t, laraveltest.Env(map[string]string{
		"BROADCAST_CONNECTION": "reverb",
		"REVERB_APP_ID":        "gym-tracker-test",
		"REVERB_APP_KEY":       "test-key",
		"REVERB_APP_SECRET":    "test-secret",
		"REVERB_HOST":          "localhost",
		"REVERB_PORT":          "8080",
		"REVERB_SCHEME":        "http",
	}))
	logging := startLoggingSession(t, client)
	jonas, ruta, ona, petras := logging.jonas, logging.ruta, logging.ona, logging.petras
	channel := sessionChannelName(logging.session.ID.String())

	for _, member := range []models.User{jonas, ruta} {
		answer := authorizeChannel(client, &member, channel).AssertOK().JSON[map[string]string]()
		if !strings.HasPrefix(answer["auth"], "test-key:") || !strings.Contains(answer["channel_data"], `"user_id":"`+formatUserID(member)+`"`) {
			t.Errorf("%s's subscription answered %v", member.Name, answer)
		}
	}

	// Invitees, outsiders, guests and other channel kinds receive nothing.
	authorizeChannel(client, &ona, channel).AssertForbidden()
	authorizeChannel(client, &petras, channel).AssertForbidden()
	authorizeChannel(client, nil, channel).AssertForbidden()
	authorizeChannel(client, &jonas, "private-sessions."+logging.session.ID.String()).AssertForbidden()
	authorizeChannel(client, &jonas, sessionChannelName("not-a-session")).AssertForbidden()
	authorizeChannel(client, &jonas, sessionChannelName(uuid.New().String())).AssertForbidden()

	// Leaving, or being removed, ends it.
	changeParticipation(client, ruta, logging.session, "leave").AssertOK()
	authorizeChannel(client, &ruta, channel).AssertForbidden()
	changeParticipation(client, ona, logging.session, "accept").AssertOK()
	authorizeChannel(client, &ona, channel).AssertOK()
	removeParticipant(client, jonas, logging.session, ona).AssertOK()
	authorizeChannel(client, &ona, channel).AssertForbidden()
}

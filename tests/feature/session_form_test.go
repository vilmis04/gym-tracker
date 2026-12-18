package feature_test

import (
	"strconv"
	"strings"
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

// The new session form (E07-T02): POST /actions/sessions, the form page
// /{locale}/sessions/new and the minimal session page it lands on.

func storeSession(client *laraveltest.Client, user models.User, body map[string]any) *webtest.Response {
	return client.ActingAs(&user).PostJSON("/actions/sessions", body)
}

func createdSessionID(t *testing.T, response *webtest.Response) uuid.UUID {
	t.Helper()

	body := response.AssertOK().JSON[struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}]()
	sessionID, err := uuid.Parse(body.Data.ID)
	if err != nil {
		t.Fatal(err)
	}

	return sessionID
}

func TestStartingASoloSessionNeedsNothingButTheStatus(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")

	sessionID := createdSessionID(t, storeSession(client, ruta, map[string]any{"status": "active"}))

	session := findSession(t, client, ruta, sessionID)
	if session.Status != models.SessionActive || session.StartedAt == nil || session.Title != nil || session.Location != nil {
		t.Fatalf("session = %+v", session.GymSession)
	}
	if len(session.Participants) != 1 || session.Participants[0].Role != models.RoleOwner {
		t.Fatalf("participants = %+v", session.Participants)
	}
	if time.Since(session.ScheduledAt) > time.Minute {
		t.Errorf("scheduled at %v, want now", session.ScheduledAt)
	}
}

func TestStartingASessionInvitesTheChosenBuddies(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona")
	makeBuddies(t, client, ruta, jonas)
	makeBuddies(t, client, ona, ruta)

	sessionID := createdSessionID(t, storeSession(client, ruta, map[string]any{
		"status":   "active",
		"title":    "  Leg day ",
		"location": "   ",
		"buddyIds": []string{formatUserID(jonas), formatUserID(ona), formatUserID(jonas)},
	}))

	session := findSession(t, client, ruta, sessionID)
	if session.Title == nil || *session.Title != "Leg day" || session.Location != nil {
		t.Errorf("title %v, location %v; want Leg day, none", session.Title, session.Location)
	}
	// The invitees see it (their Invitations tab lists invited rows, E07-T03).
	for _, invitee := range []models.User{jonas, ona} {
		assertInviteStatus(t, client, session.GymSession, invitee, models.InviteInvited)
		client.AssertDatabaseHas("session_participants", db.Values{
			"session_id": sessionID, "user_id": invitee.ID, "invited_by": ruta.ID,
		})
		findSession(t, client, invitee, sessionID)
	}
	client.AssertDatabaseCount("session_participants", 3)
}

func TestOnlyBuddiesCanBeInvitedFromTheForm(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, stranger := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Petras")
	makeBuddies(t, client, ruta, jonas)
	client.ActingAs(&ruta).PostJSON(requestPath(stranger), nil).AssertOK()

	for _, invitee := range []models.User{stranger, ruta} {
		storeSession(client, ruta, map[string]any{
			"status": "active", "buddyIds": []string{formatUserID(jonas), formatUserID(invitee)},
		}).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	}
	// All or nothing: no session is left behind.
	client.AssertDatabaseEmpty("gym_sessions")
	client.AssertDatabaseEmpty("session_participants")

	storeSession(client, ruta, map[string]any{"status": "active", "buddyIds": []string{"not-an-id"}}).
		AssertStatus(422).AssertJSONPath("error", "VALIDATION")
}

func TestPlanningForLaterNeedsATimeInTheFuture(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	past := time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)

	for _, body := range []map[string]any{
		{"status": "planned"},
		{"status": "planned", "scheduledAt": nil},
		{"status": "planned", "scheduledAt": past},
		{"status": "planned", "scheduledAt": "tomorrow"},
		{"status": "completed"},
		{"status": "active", "title": strings.Repeat("a", 81)},
		{"status": "active", "location": strings.Repeat("ą", 81)},
		{},
	} {
		storeSession(client, ruta, body).AssertStatus(422).AssertJSONPath("error", "VALIDATION")
	}
	client.AssertDatabaseEmpty("gym_sessions")

	// Start now always works, whatever time was picked.
	createdSessionID(t, storeSession(client, ruta, map[string]any{"status": "active", "scheduledAt": past}))

	// The browser sends toISOString(): milliseconds and Z.
	nextWeek := time.Date(2026, 12, 29, 17, 0, 0, 0, time.UTC)
	if nextWeek.Before(time.Now()) {
		nextWeek = time.Now().Add(7 * 24 * time.Hour).Truncate(time.Hour)
	}
	sessionID := createdSessionID(t, storeSession(client, ruta, map[string]any{
		"status":      "planned",
		"scheduledAt": nextWeek.Format("2006-01-02T15:04:05.000Z07:00"),
		"title":       strings.Repeat("a", 80),
	}))
	planned := findSession(t, client, ruta, sessionID)
	if planned.Status != models.SessionPlanned || !planned.ScheduledAt.Equal(nextWeek) || planned.StartedAt != nil {
		t.Errorf("planned = %+v", planned.GymSession)
	}
}

func TestTheFormOffersOnlyBuddies(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona, petras := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona"), createUser(client, "Petras")
	makeBuddies(t, client, ruta, jonas)
	client.ActingAs(&ruta).PostJSON(requestPath(ona), nil).AssertOK()
	client.ActingAs(&petras).PostJSON(requestPath(ruta), nil).AssertOK()

	client.ActingAs(&ruta).Get("/en/sessions/new?buddy="+formatUserID(jonas)).
		AssertOK().
		AssertInertia("SessionNew").
		AssertTitle("New session · Gym Tracker").
		AssertProp("preselectedBuddyId", formatUserID(jonas)).
		AssertProp("recentLocations", []string{}).
		AssertProp("activeSession", nil).
		AssertInertiaMatches(func(props *webtest.JSON) {
			props.Count("buddies", 1).
				Equals("buddies.0.user.id", formatUserID(jonas)).
				Equals("buddies.0.lastTrainedTogetherAt", nil).
				Etc()
		})

	// ?buddy= only picks one of the user's buddies.
	for _, query := range []string{formatUserID(ona), formatUserID(petras), formatUserID(ruta), "x", ""} {
		client.ActingAs(&ruta).Get("/lt/sessions/new?buddy="+query).
			AssertOK().
			AssertTitle("Nauja treniruotė · Gym Tracker").
			AssertProp("preselectedBuddyId", nil)
	}

	client.NewBrowser().Get("/en/sessions/new").AssertRedirect("/sign-in")
	client.PostJSON("/actions/sessions", map[string]any{"status": "active"}).AssertStatus(401)
}

func TestTheFormWarnsAboutAnActiveSessionAndSuggestsRecentLocations(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	makeBuddies(t, client, ruta, jonas)
	createWithLocation := func(owner models.User, location string, status models.SessionStatus, scheduledAt time.Time) models.GymSession {
		session, err := actions.CreateSession(client.Context(), owner.ID, actions.SessionFields{Location: &location, ScheduledAt: scheduledAt}, status)
		if err != nil {
			t.Fatal(err)
		}
		return session
	}
	future := time.Now().Add(24 * time.Hour)

	createWithLocation(ruta, "Old gym", models.SessionPlanned, future)
	createWithLocation(ruta, "Home gym", models.SessionPlanned, future.Add(time.Hour))
	cancelled := createWithLocation(ruta, "Cancelled gym", models.SessionPlanned, future.Add(2*time.Hour))
	changeStatus(t, client, ruta, cancelled, models.SessionCancelled)
	createWithLocation(jonas, "Jonas's gym", models.SessionPlanned, future.Add(3*time.Hour))
	invited := createWithLocation(jonas, "Invited gym", models.SessionPlanned, future.Add(4*time.Hour))
	if err := actions.InviteToSession(client.Context(), jonas.ID, invited.ID, ruta.ID); err != nil {
		t.Fatal(err)
	}
	joined := createWithLocation(jonas, "Home gym", models.SessionActive, time.Now())
	joinSession(t, client, joined, ruta)

	client.ActingAs(&ruta).Get("/en/sessions/new").
		AssertOK().
		AssertProp("recentLocations", []string{"Home gym", "Old gym"}).
		AssertProp("activeSession.id", joined.ID.String()).
		AssertProp("activeSession.title", nil)

	client.ActingAs(&jonas).Get("/en/sessions/new").AssertProp("activeSession.id", joined.ID.String())
	changeStatus(t, client, jonas, joined, models.SessionCompleted)
	client.ActingAs(&ruta).Get("/en/sessions/new").AssertProp("activeSession", nil)
}

func TestTheSessionPageShowsTheSessionToItsMembersAndInvitees(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, stranger := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Petras")
	makeBuddies(t, client, ruta, jonas)
	// Tuesday 22 December 2026 in UTC, but Wednesday 00:30 in Vilnius (UTC+2),
	// the reader's time zone (no TIME_ZONE cookie: the default).
	tuesdayNight := time.Date(2026, 12, 22, 22, 30, 0, 0, time.UTC)
	if tuesdayNight.Before(time.Now()) {
		t.Skip("the fixed date is in the past")
	}
	session, err := actions.StartSession(client.Context(), ruta.ID, actions.SessionFields{ScheduledAt: tuesdayNight}, models.SessionPlanned, []int64{jonas.ID})
	if err != nil {
		t.Fatal(err)
	}
	path := "/sessions/" + session.ID.String()

	client.ActingAs(&ruta).Get("/lt"+path).
		AssertOK().
		AssertInertia("Session").
		AssertTitle("Trečiadienio treniruotė · Gym Tracker").
		AssertProp("isOwner", true).
		AssertProp("session.status", "planned").
		AssertProp("session.participants.0.role", "owner").
		AssertProp("session.participants.1.user.id", formatUserID(jonas)).
		AssertProp("session.participants.1.inviteStatus", "invited")
	client.ActingAs(&jonas).Get("/en"+path).
		AssertOK().
		AssertTitle("Wednesday session · Gym Tracker").
		AssertProp("isOwner", false)

	client.ActingAs(&stranger).Get("/en" + path).AssertNotFound()
	client.ActingAs(&ruta).Get("/en/sessions/" + uuid.New().String()).AssertNotFound()
	client.ActingAs(&ruta).Get("/en/sessions/not-a-session").AssertNotFound()
	client.NewBrowser().Get("/en" + path).AssertRedirect("/sign-in")
}

func TestTheBuddyListShowsWhenYouLastTrainedTogether(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona, petras := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona"), createUser(client, "Petras")
	makeBuddies(t, client, ruta, jonas)
	makeBuddies(t, client, ruta, ona)
	makeBuddies(t, client, ruta, petras)

	// Completed with Jonas twice (the later start counts), with Ona once but
	// she left; Petras only invited to a completed one, and in an active one.
	first := createSession(t, client, ruta, models.SessionActive)
	joinSession(t, client, first, jonas)
	changeStatus(t, client, jonas, first, models.SessionCompleted)
	second := createSession(t, client, jonas, models.SessionActive)
	joinSession(t, client, second, ruta)
	changeStatus(t, client, ruta, second, models.SessionCompleted)
	left := createSession(t, client, ruta, models.SessionActive)
	joinSession(t, client, left, ona)
	if err := actions.LeaveSession(client.Context(), ona.ID, left.ID); err != nil {
		t.Fatal(err)
	}
	changeStatus(t, client, ruta, left, models.SessionCompleted)
	invitedOnly := createSession(t, client, ruta, models.SessionActive)
	if err := actions.InviteToSession(client.Context(), ruta.ID, invitedOnly.ID, petras.ID); err != nil {
		t.Fatal(err)
	}
	changeStatus(t, client, ruta, invitedOnly, models.SessionCompleted)
	active := createSession(t, client, ruta, models.SessionActive)
	joinSession(t, client, active, petras)

	if _, err := db.Exec(client.Context(), "update gym_sessions set started_at = started_at - interval '3 days' where id = ?", first.ID); err != nil {
		t.Fatal(err)
	}
	secondStart := findSession(t, client, ruta, second.ID).StartedAt

	buddies, err := actions.ListBuddies(client.Context(), ruta.ID)
	if err != nil {
		t.Fatal(err)
	}
	lastTrained := map[string]*time.Time{}
	for _, buddy := range buddies {
		lastTrained[buddy.User.DisplayName] = buddy.LastTrainedTogetherAt
	}
	if at := lastTrained["Jonas"]; at == nil || !at.Equal(*secondStart) {
		t.Errorf("Jonas: %v, want %v", at, secondStart)
	}
	if lastTrained["Ona"] != nil || lastTrained["Petras"] != nil {
		t.Errorf("Ona %v, Petras %v; want none", lastTrained["Ona"], lastTrained["Petras"])
	}

	// The Buddies page sends it too, from the other side.
	client.ActingAs(&jonas).Get("/en/buddies").
		AssertProp("buddies.0.user.id", formatUserID(ruta)).
		AssertProp("buddies.0.lastTrainedTogetherAt", secondStart.UTC().Format(time.RFC3339Nano))
}

func formatUserID(user models.User) string {
	return strconv.FormatInt(user.ID, 10)
}

package feature_test

import (
	"net/url"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/actions"
	"app/models"
	"app/tests"
)

// Home (E07-T07): the active session or Start session, Up next, the pending
// rows and the new-user onboarding, all in the page's props.

func homePage(client *laraveltest.Client, user models.User) *webtest.Response {
	return client.ActingAs(&user).Get("/en/dashboard").AssertOK().AssertInertia("Home")
}

func sessionRowID(row *sessionRow) string {
	if row == nil {
		return "none"
	}

	return row.ID
}

func TestHomeShowsTheActiveSessionAndTheNextPlannedOne(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	makeBuddies(t, client, ruta, jonas)
	now := time.Now()

	planSession(t, client, ruta, now.Add(48*time.Hour))
	sooner := planSession(t, client, jonas, now.Add(24*time.Hour))
	joinSession(t, client, sooner, ruta)
	// Not Ruta's: only invited, or someone else's.
	invite(t, client, planSession(t, client, jonas, now.Add(time.Hour)), ruta)
	planSession(t, client, jonas, now.Add(2*time.Hour))

	home := homePage(client, ruta)
	if active := home.Prop[*sessionRow]("activeSession"); active != nil {
		t.Errorf("activeSession = %+v, want none", active)
	}
	upNext := home.Prop[*sessionRow]("upNextSession")
	if sessionRowID(upNext) != sooner.ID.String() || upNext.CompanionNames[0] != "Jonas" {
		t.Errorf("upNextSession = %+v, want the sooner one, with Jonas", upNext)
	}

	older := createSession(t, client, ruta, models.SessionActive)
	if _, err := db.Exec(client.Context(), "update gym_sessions set started_at = started_at - interval '1 hour' where id = ?", older.ID); err != nil {
		t.Fatal(err)
	}
	newest := createSession(t, client, jonas, models.SessionActive)
	joinSession(t, client, newest, ruta)

	home = homePage(client, ruta)
	upcoming := sessionsPage(client, ruta, nil).Prop[[]sessionRow]("upcoming")
	// Home shows what the Upcoming tab lists first: the latest started
	// active session, and the first planned one.
	if got := sessionRowID(home.Prop[*sessionRow]("activeSession")); got != newest.ID.String() || got != upcoming[0].ID {
		t.Errorf("activeSession = %s, want the newest active session %s", got, newest.ID)
	}
	if got := sessionRowID(home.Prop[*sessionRow]("upNextSession")); got != sooner.ID.String() || got != upcoming[2].ID {
		t.Errorf("upNextSession = %s, want %s", got, sooner.ID)
	}
}

func TestHomeCountsMatchTheirPages(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona, petras := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona"), createUser(client, "Petras")
	makeBuddies(t, client, ruta, jonas)
	makeBuddies(t, client, ruta, ona)
	now := time.Now()

	invite(t, client, planSession(t, client, jonas, now.Add(24*time.Hour)), ruta)
	invite(t, client, createSession(t, client, ona, models.SessionActive), ruta)
	cancelled := planSession(t, client, jonas, now.Add(time.Hour))
	invite(t, client, cancelled, ruta)
	changeStatus(t, client, jonas, cancelled, models.SessionCancelled)
	client.ActingAs(&petras).PostJSON(requestPath(ruta), nil).AssertOK()

	home := homePage(client, ruta).
		AssertProp("pendingSessionInvitationCount", 2).
		AssertProp("pendingBuddyRequestCount", 1)

	invitations := sessionsPage(client, ruta, url.Values{"tab": {"invitations"}}).Prop[[]sessionRow]("invitations")
	if got := home.Prop[int]("pendingSessionInvitationCount"); got != len(invitations) {
		t.Errorf("session invitations: Home says %d, the Invitations tab lists %d", got, len(invitations))
	}
	client.ActingAs(&ruta).Get("/en/buddies").AssertInertiaMatches(func(props *webtest.JSON) {
		props.Count("incomingRequests", home.Prop[int]("pendingBuddyRequestCount")).Etc()
	})
}

func TestANewUserSeesOnboardingUntilTheyCompleteASession(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")

	assertOnboarding := func(want *actions.OnboardingProgress) {
		t.Helper()
		got := homePage(client, ruta).Prop[*actions.OnboardingProgress]("onboarding")
		if (got == nil) != (want == nil) || (got != nil && *got != *want) {
			t.Errorf("onboarding = %+v, want %+v", got, want)
		}
	}

	home := homePage(client, ruta).
		AssertProp("pendingSessionInvitationCount", 0).
		AssertProp("pendingBuddyRequestCount", 0)
	if active, upNext := home.Prop[*sessionRow]("activeSession"), home.Prop[*sessionRow]("upNextSession"); active != nil || upNext != nil {
		t.Errorf("a new user's sessions = %+v, %+v, want none", active, upNext)
	}
	assertOnboarding(&actions.OnboardingProgress{})

	makeBuddies(t, client, ruta, jonas)
	// Planned or only invited doesn't count as starting a session.
	planSession(t, client, ruta, time.Now().Add(time.Hour))
	invite(t, client, createSession(t, client, jonas, models.SessionActive), ruta)
	assertOnboarding(&actions.OnboardingProgress{HasBuddy: true})

	session := createSession(t, client, ruta, models.SessionActive)
	assertOnboarding(&actions.OnboardingProgress{HasBuddy: true, HasStartedSession: true})

	// Her first logged set marks the step; onboarding ends with a completed session.
	squat := addSessionExercise(t, client, ruta, session, createExercise(t, client, ruta, "Belt squat", nil).ID)
	logSet(t, client, ruta, squat, ruta, "60", 8)
	assertOnboarding(&actions.OnboardingProgress{HasBuddy: true, HasStartedSession: true, HasLoggedSet: true})

	changeStatus(t, client, ruta, session, models.SessionCompleted)
	assertOnboarding(nil)
}

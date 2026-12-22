package feature_test

import (
	"net/url"
	"slices"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/actions"
	"app/models"
	"app/tests"
)

// The Sessions page (E07-T03): Upcoming, Invitations and History, read from
// /{locale}/sessions.

type sessionRow struct {
	ID             string                  `json:"id"`
	Status         string                  `json:"status"`
	CompanionNames []string                `json:"companionNames"`
	InvitedCount   int                     `json:"invitedCount"`
	InvitedBy      *actions.BuddyUser      `json:"invitedBy"`
	Results        *actions.SessionResults `json:"results"`
}

// historyPage is the history prop: one page of a cursor paginator.
type historyPage struct {
	Data       []sessionRow `json:"data"`
	NextCursor *string      `json:"next_cursor"`
}

func sessionsPage(client *laraveltest.Client, user models.User, query url.Values) *webtest.Response {
	return client.ActingAs(&user).Get("/en/sessions?" + query.Encode()).AssertOK().AssertInertia("Sessions")
}

func sessionRowIDs(rows []sessionRow) []string {
	ids := make([]string, 0, len(rows))
	for _, row := range rows {
		ids = append(ids, row.ID)
	}

	return ids
}

func planSession(t *testing.T, client *laraveltest.Client, owner models.User, scheduledAt time.Time) models.GymSession {
	t.Helper()

	session, err := actions.CreateSession(client.Context(), owner.ID, actions.SessionFields{ScheduledAt: scheduledAt}, models.SessionPlanned)
	if err != nil {
		t.Fatal(err)
	}

	return session
}

func invite(t *testing.T, client *laraveltest.Client, session models.GymSession, invitee models.User) {
	t.Helper()

	if err := actions.InviteToSession(client.Context(), *session.OwnerID, session.ID, invitee.ID); err != nil {
		t.Fatal(err)
	}
}

// completeSessionStartedAt completes an active session and moves its start
// to startedAt (the database clock sets it; tests backdate with SQL).
func completeSessionStartedAt(t *testing.T, client *laraveltest.Client, owner models.User, startedAt time.Time) models.GymSession {
	t.Helper()

	session := changeStatus(t, client, owner, createSession(t, client, owner, models.SessionActive), models.SessionCompleted)
	if _, err := db.Exec(client.Context(), "update gym_sessions set started_at = ?, completed_at = ? where id = ?",
		startedAt.UTC(), startedAt.Add(time.Hour).UTC(), session.ID); err != nil {
		t.Fatal(err)
	}

	return session
}

func TestUpcomingPinsTheActiveSessionThenPlannedOnesSoonestFirst(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona")
	makeBuddies(t, client, ruta, jonas)
	makeBuddies(t, client, ruta, ona)
	makeBuddies(t, client, jonas, ona)
	now := time.Now()

	later := planSession(t, client, ruta, now.Add(72*time.Hour))
	invite(t, client, later, ona)
	sooner := planSession(t, client, jonas, now.Add(24*time.Hour))
	joinSession(t, client, sooner, ruta)
	joinSession(t, client, sooner, ona)
	// Planned for a time that passed: still planned, so first of the planned.
	overdue := planSession(t, client, ruta, now.Add(-2*time.Hour))
	active := createSession(t, client, ruta, models.SessionActive)
	joinSession(t, client, active, jonas)
	// Not upcoming: completed, cancelled, only invited, someone else's.
	changeStatus(t, client, ruta, createSession(t, client, ruta, models.SessionActive), models.SessionCompleted)
	changeStatus(t, client, ruta, planSession(t, client, ruta, now.Add(time.Hour)), models.SessionCancelled)
	invite(t, client, planSession(t, client, jonas, now.Add(2*time.Hour)), ruta)
	planSession(t, client, ona, now.Add(time.Hour))

	upcoming := sessionsPage(client, ruta, nil).AssertProp("tab", "upcoming").Prop[[]sessionRow]("upcoming")

	want := []string{active.ID.String(), overdue.ID.String(), sooner.ID.String(), later.ID.String()}
	if got := sessionRowIDs(upcoming); !slices.Equal(got, want) {
		t.Fatalf("upcoming = %q, want %q (active, overdue, sooner, later)", got, want)
	}
	if upcoming[0].Status != "active" || !slices.Equal(upcoming[0].CompanionNames, []string{"Jonas"}) {
		t.Errorf("active row = %+v", upcoming[0])
	}
	// The owner first, never the reader.
	if got := upcoming[2].CompanionNames; !slices.Equal(got, []string{"Jonas", "Ona"}) {
		t.Errorf("sooner's companions = %q, want Jonas (owner), Ona", got)
	}
	if row := upcoming[3]; len(row.CompanionNames) != 0 || row.InvitedCount != 1 || row.InvitedBy != nil {
		t.Errorf("later row = %+v, want no companions, 1 invited", row)
	}

	// A second active session: both pinned, the latest started first.
	if _, err := db.Exec(client.Context(), "update gym_sessions set started_at = started_at - interval '1 hour' where id = ?", active.ID); err != nil {
		t.Fatal(err)
	}
	newest := createSession(t, client, jonas, models.SessionActive)
	joinSession(t, client, newest, ruta)
	upcoming = sessionsPage(client, ruta, nil).Prop[[]sessionRow]("upcoming")
	if got := sessionRowIDs(upcoming)[:2]; !slices.Equal(got, []string{newest.ID.String(), active.ID.String()}) {
		t.Errorf("pinned = %q, want the newest active session, then the other", got)
	}
}

func TestTheInvitationsTabListsPendingInvitationsAndCountsThem(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona")
	makeBuddies(t, client, ruta, jonas)
	makeBuddies(t, client, ruta, ona)
	now := time.Now()

	friday := planSession(t, client, jonas, now.Add(48*time.Hour))
	invite(t, client, friday, ruta)
	thursday := planSession(t, client, ona, now.Add(24*time.Hour))
	invite(t, client, thursday, ruta)
	ongoing := createSession(t, client, jonas, models.SessionActive)
	invite(t, client, ongoing, ruta)
	// Not pending: declined, accepted, cancelled or completed meanwhile.
	declined := planSession(t, client, jonas, now.Add(time.Hour))
	invite(t, client, declined, ruta)
	if err := actions.DeclineSessionInvitation(client.Context(), ruta.ID, declined.ID); err != nil {
		t.Fatal(err)
	}
	joinSession(t, client, planSession(t, client, jonas, now.Add(time.Hour)), ruta)
	cancelled := planSession(t, client, jonas, now.Add(time.Hour))
	invite(t, client, cancelled, ruta)
	changeStatus(t, client, jonas, cancelled, models.SessionCancelled)
	completed := createSession(t, client, ona, models.SessionActive)
	invite(t, client, completed, ruta)
	changeStatus(t, client, ona, completed, models.SessionCompleted)

	invitations := sessionsPage(client, ruta, url.Values{"tab": {"invitations"}}).
		AssertProp("tab", "invitations").
		Prop[[]sessionRow]("invitations")

	want := []string{ongoing.ID.String(), thursday.ID.String(), friday.ID.String()}
	if got := sessionRowIDs(invitations); !slices.Equal(got, want) {
		t.Fatalf("invitations = %q, want %q (soonest first)", got, want)
	}
	if by := invitations[1].InvitedBy; by == nil || by.DisplayName != "Ona" || by.ID != formatUserID(ona) {
		t.Errorf("thursday invited by %+v, want Ona", by)
	}
	// The reader isn't counted among the others still invited.
	if invitations[1].InvitedCount != 0 || !slices.Equal(invitations[1].CompanionNames, []string{"Ona"}) {
		t.Errorf("thursday row = %+v", invitations[1])
	}

	// The tab label and Home (E07-T07) count exactly these rows.
	count, err := actions.CountPendingSessionInvitations(client.Context(), ruta.ID)
	if err != nil {
		t.Fatal(err)
	}
	if count != len(invitations) {
		t.Errorf("count = %d, the list has %d", count, len(invitations))
	}

	// Accepting moves it to Upcoming; the count follows.
	if err := actions.AcceptSessionInvitation(client.Context(), ruta.ID, thursday.ID); err != nil {
		t.Fatal(err)
	}
	page := sessionsPage(client, ruta, nil)
	if got := sessionRowIDs(page.Prop[[]sessionRow]("invitations")); len(got) != 2 || slices.Contains(got, thursday.ID.String()) {
		t.Errorf("after accepting, invitations = %q", got)
	}
	if got := sessionRowIDs(page.Prop[[]sessionRow]("upcoming")); !slices.Contains(got, thursday.ID.String()) {
		t.Errorf("after accepting, upcoming = %q", got)
	}
	if count, _ := actions.CountPendingSessionInvitations(client.Context(), ruta.ID); count != 2 {
		t.Errorf("count after accepting = %d, want 2", count)
	}
}

func TestHistoryPagesNewestFirstWithoutDuplicates(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	makeBuddies(t, client, ruta, jonas)
	start := time.Date(2026, 6, 1, 18, 0, 0, 0, time.UTC)

	// 45 sessions, the last two at the very same time (ties go by id).
	for i := range 45 {
		completeSessionStartedAt(t, client, ruta, start.Add(time.Duration(min(i, 43))*24*time.Hour))
	}
	// A cancelled session is listed (muted) by when it was planned for.
	cancelled := changeStatus(t, client, ruta, planSession(t, client, ruta, time.Now().Add(time.Hour)), models.SessionCancelled)
	// Not history: planned, active, someone else's, one Rūta left.
	planSession(t, client, ruta, time.Now().Add(time.Hour))
	createSession(t, client, ruta, models.SessionActive)
	completeSessionStartedAt(t, client, jonas, start)
	left := createSession(t, client, jonas, models.SessionActive)
	joinSession(t, client, left, ruta)
	if err := actions.LeaveSession(client.Context(), ruta.ID, left.ID); err != nil {
		t.Fatal(err)
	}
	changeStatus(t, client, jonas, left, models.SessionCompleted)

	sortedIDs, err := db.Select[string](client.Context(), `
		select id::text from gym_sessions where owner_id = ? and status in ('completed', 'cancelled')
		order by coalesce(started_at, scheduled_at) desc, id desc`, ruta.ID)
	if err != nil {
		t.Fatal(err)
	}
	if sortedIDs[0] != cancelled.ID.String() || len(sortedIDs) != 46 {
		t.Fatalf("setup: %d sessions, first %s", len(sortedIDs), sortedIDs[0])
	}

	var listed []string
	query := url.Values{"tab": {"history"}}
	for number := 1; ; number++ {
		page := sessionsPage(client, ruta, query).Prop[historyPage]("history")
		if len(page.Data) > actions.SessionHistoryPageSize {
			t.Fatalf("page %d has %d rows", number, len(page.Data))
		}
		listed = append(listed, sessionRowIDs(page.Data)...)
		if number == 1 {
			if page.Data[0].Status != "cancelled" {
				t.Errorf("first row = %+v, want the cancelled session", page.Data[0])
			}
			// Finishing a session while scrolling doesn't shift the next page.
			completeSessionStartedAt(t, client, ruta, time.Now())
		}
		if page.NextCursor == nil {
			break
		}
		if len(page.Data) != actions.SessionHistoryPageSize {
			t.Fatalf("page %d has %d rows but another page follows", number, len(page.Data))
		}
		query.Set("cursor", *page.NextCursor)
	}

	if !slices.Equal(listed, sortedIDs) {
		t.Fatalf("history listed %d sessions:\n%q\nwant\n%q", len(listed), listed, sortedIDs)
	}
	// The next pages load as a partial reload of the history prop only.
	sessionsPage(client, ruta, url.Values{"tab": {"history"}}).
		ReloadOnly("history").
		AssertPropMissing("upcoming").
		AssertPropMissing("invitations")

	// An edited cursor starts over rather than failing.
	sessionsPage(client, ruta, url.Values{"cursor": {"garbage"}}).AssertProp("history.data.0.id", cancelled.ID.String())
}

func TestTheSessionsPageOpensTheTabInTheURL(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")

	for query, want := range map[string]string{"": "upcoming", "tab=history": "history", "tab=invitations": "invitations", "tab=nope": "upcoming"} {
		client.ActingAs(&ruta).Get("/lt/sessions?"+query).
			AssertOK().
			AssertTitle("Treniruotės · Gym Tracker").
			AssertProp("tab", want).
			AssertProp("upcoming", []any{}).
			AssertProp("invitations", []any{}).
			AssertProp("history.data", []any{})
	}
	client.NewBrowser().Get("/en/sessions").AssertRedirect("/sign-in")
}

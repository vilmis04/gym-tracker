package feature_test

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"go.laravel.com/auth/social"
	"go.laravel.com/broadcasttest"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/pagination"
	"go.laravel.com/webtest"
	"uuid"

	"app/actions"
	"app/database/factories"
	"app/events"
	"app/models"
	"app/tests"
)

// Deleting an account (E10-T05): nothing that identifies the user stays, and
// nobody else loses anything.

// traceableUserID can't be mistaken for another number in a row.
const traceableUserID = 987654321987

func createTraceableUser(client *laraveltest.Client) models.User {
	return client.Create(factories.User, func(user *models.User) {
		user.ID = traceableUserID
		user.Name = "Zenonas Traceable"
		user.Email = "zenonas@traceable.example"
		user.ProviderID = new("google-traceable")
		user.InviteCode = "traceableInvite1"
		user.AvatarURL = new("https://lh3.googleusercontent.com/a/traceable")
	})
}

func deleteAccount(t *testing.T, client *laraveltest.Client, user models.User) {
	t.Helper()

	if err := actions.DeleteAccount(client.Context(), user.ID); err != nil {
		t.Fatal(err)
	}
}

func saveNote(t *testing.T, client *laraveltest.Client, user models.User, exercise models.SessionExercise, participant models.User, note string) {
	t.Helper()

	if _, err := actions.SaveSessionExerciseNote(client.Context(), user.ID, exercise.ID, participant.ID, note); err != nil {
		t.Fatal(err)
	}
}

func assertPropCount(t *testing.T, page *webtest.Response, path string, want int) {
	t.Helper()

	if got := len(page.Prop[[]any](path)); got != want {
		t.Errorf("%s has %d items, want %d", path, got, want)
	}
}

func trySQL(ctx context.Context, statement string, bindings ...any) error {
	_, err := db.Exec(ctx, statement, bindings...)

	return err
}

// listRowsAbout lists "table: row" for every row of every table that holds
// one of the texts in any column.
func listRowsAbout(t *testing.T, client *laraveltest.Client, texts ...string) []string {
	t.Helper()

	tables, err := db.Select[string](client.Context(), `
		select table_name::text from information_schema.tables
		where table_schema = current_schema() and table_type = 'BASE TABLE'
		order by table_name`)
	if err != nil {
		t.Fatal(err)
	}
	var found []string
	for _, table := range tables {
		rows, err := db.Select[string](client.Context(), fmt.Sprintf(`
			select kept::text from %q as kept
			where exists (select 1 from unnest(?::text[]) as wanted where strpos(kept::text, wanted) > 0)`, table), texts)
		if err != nil {
			t.Fatal(err)
		}
		for _, row := range rows {
			found = append(found, table+": "+row)
		}
	}

	return found
}

type userReference struct {
	TableName  string
	ColumnName string
}

// listUserReferences reads from the database's catalog which columns hold a
// user's id: every foreign key to users, and user_id without one.
func listUserReferences(t *testing.T, client *laraveltest.Client) []userReference {
	t.Helper()

	references, err := db.Select[userReference](client.Context(), `
		select conrelid::regclass::text as table_name, attname::text as column_name
		from pg_constraint
		join pg_attribute on attrelid = conrelid and attnum = any(conkey)
		where confrelid = 'users'::regclass
		union
		select columns.table_name::text, columns.column_name::text
		from information_schema.columns
		join information_schema.tables using (table_schema, table_name)
		where table_schema = current_schema() and table_type = 'BASE TABLE' and column_name = 'user_id'
		order by 1, 2`)
	if err != nil {
		t.Fatal(err)
	}

	return references
}

func TestNoRowMentionsADeletedUser(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	zenonas, ruta, ona, kazys := createTraceableUser(client), createUser(client, "Rūta"), createUser(client, "Ona"), createUser(client, "Kazys")

	// As requester, as addressee, and waiting for an answer.
	makeBuddies(t, client, zenonas, ruta)
	makeBuddies(t, client, ona, zenonas)
	if _, err := actions.SendBuddyRequest(ctx, zenonas.ID, kazys.ID); err != nil {
		t.Fatal(err)
	}
	machine := createMachine(t, client, zenonas, "Belt squat machine")
	squat := createExercise(t, client, zenonas, "Belt squat", &machine)
	// Owner of one session, participant of another, in both of which they
	// typed for others and others for them.
	for _, session := range []models.GymSession{
		createSession(t, client, zenonas, models.SessionActive), createSession(t, client, ona, models.SessionActive),
	} {
		other := ruta
		if session.IsOwnedBy(ona.ID) {
			other = ona
			joinSession(t, client, session, zenonas)
		} else {
			joinSession(t, client, session, ruta)
		}
		exercise := addSessionExercise(t, client, zenonas, session, squat.ID)
		for _, participant := range []models.User{zenonas, other} {
			logSet(t, client, zenonas, exercise, participant, "50", 5)
			logSet(t, client, other, exercise, participant, "55", 5)
			saveNote(t, client, zenonas, exercise, participant, "Good depth")
		}
	}
	for table, columns := range map[string]string{
		"sessions":    "(id, user_id, ip_address, payload, last_activity) values ('phone', 987654321987, '203.0.113.7', '', now())",
		"failed_jobs": `(job_id, connection, queue, payload, error, failed_at) values ('failed', 'database', 'default', '{"data":{"channels":["private-users.987654321987"],"data":{"requesterId":"987654321987","requesterName":"Zenonas Traceable"}}}', 'no Reverb', now())`,
	} {
		if _, err := db.Exec(ctx, "insert into "+table+" "+columns); err != nil {
			t.Fatal(err)
		}
	}
	// A new reference to users needs a row here, so that what the deletion
	// does with it is decided.
	for _, reference := range listUserReferences(t, client) {
		if countRows(t, client, fmt.Sprintf("select count(*) from %q where %q = ?", reference.TableName, reference.ColumnName), zenonas.ID) == 0 {
			t.Errorf("%s.%s references users: have this test's user in it", reference.TableName, reference.ColumnName)
		}
	}

	deleteAccount(t, client, zenonas)

	traces := []string{formatUserID(zenonas), zenonas.Name, zenonas.Email, *zenonas.ProviderID, zenonas.InviteCode, *zenonas.AvatarURL}
	if found := listRowsAbout(t, client, traces...); len(found) > 0 {
		t.Errorf("still mention the deleted user:\n%s", strings.Join(found, "\n"))
	}
	// What they added to the catalog stays, by nobody.
	client.AssertDatabaseHas("exercises", db.Values{"id": squat.ID, "created_by": nil})
	client.AssertDatabaseHas("machines", db.Values{"id": machine.ID, "created_by": nil})
}

// readHistory is everything user sees of their own training.
func readHistory(t *testing.T, client *laraveltest.Client, user models.User) string {
	t.Helper()

	ctx := client.Context()
	history, err := actions.ListSessionHistory(ctx, user.ID, pagination.Page{Size: 100})
	if err != nil {
		t.Fatal(err)
	}
	results := make([]string, 0, len(history.Items()))
	for _, session := range history.Items() {
		results = append(results, fmt.Sprintf("%s %s %+v", session.ID, session.Status, *session.Results))
	}
	overviews, err := actions.ListExerciseOverviews(ctx, user.ID, "en")
	if err != nil {
		t.Fatal(err)
	}
	export, err := actions.ExportAccount(ctx, user, "en")
	if err != nil {
		t.Fatal(err)
	}

	return toJSON(t, map[string]any{"results": results, "overviews": overviews, "sessions": export.Sessions})
}

func TestOthersKeepTheirHistoryAndSeeADeletedUser(t *testing.T) {
	for _, state := range []string{"active", "completed", "locked"} {
		t.Run(state, func(t *testing.T) {
			client := tests.New(t)
			logging := startLoggingSession(t, client)
			jonas, ruta, session, exercise := logging.jonas, logging.ruta, logging.session, logging.exercise
			logSet(t, client, jonas, exercise, jonas, "100", 5)
			rutasSet := logSet(t, client, ruta, exercise, ruta, "50", 5)
			typedByJonas := logSet(t, client, jonas, exercise, ruta, "55", 5)
			saveNote(t, client, jonas, exercise, ruta, "Knees out")
			if state != "active" {
				changeStatus(t, client, jonas, session, models.SessionCompleted)
			}
			if state == "locked" {
				backdateCompletion(t, client, session, 8)
			}
			before := readHistory(t, client, ruta)

			deleteAccount(t, client, jonas)

			// Only her role changes: the session is hers now.
			after := strings.ReplaceAll(readHistory(t, client, ruta), `"role":"owner"`, `"role":"participant"`)
			if after != before {
				t.Errorf("Rūta's history changed from\n%s\nto\n%s", before, after)
			}
			page := client.ActingAs(&ruta).Get("/en/sessions/"+session.ID.String()).AssertOK().
				AssertProp("isOwner", true).
				AssertProp("isLocked", state == "locked").
				AssertProp("session.deletedParticipantCount", 1).
				AssertProp("session.participants.0.user.displayName", "Rūta").
				AssertProp("session.participants.0.role", "owner").
				AssertProp("loggedExercises.0.sets.0.id", rutasSet.ID.String()).
				AssertProp("loggedExercises.0.sets.0.recordedBy", formatUserID(ruta)).
				AssertProp("loggedExercises.0.sets.1.id", typedByJonas.ID.String()).
				AssertProp("loggedExercises.0.sets.1.recordedBy", nil).
				AssertProp("loggedExercises.0.notes.0.note", "Knees out").
				AssertProp("loggedExercises.0.notes.0.updatedBy", nil)
			page.AssertDontSee("Jonas")
			assertPropCount(t, page, "session.participants", 2)
			assertPropCount(t, page, "loggedExercises.0.sets", 2)
			client.AssertDatabaseHas("session_participants", db.Values{
				"session_id": session.ID, "user_id": ruta.ID, "role": "owner", "invite_status": "accepted", "invited_by": nil,
			})
			// Ona's invitation now comes from the new owner.
			if state == "active" {
				client.ActingAs(&logging.ona).Get("/en/sessions?tab=invitations").AssertProp("invitations.0.invitedBy.displayName", "Rūta")
			}
		})
	}
}

func TestASessionGoesToWhoeverJoinedFirst(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, ona, kazys := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona"), createUser(client, "Kazys")
	session := createSession(t, client, jonas, models.SessionPlanned)
	for _, buddy := range []models.User{ruta, ona, kazys} {
		makeBuddies(t, client, jonas, buddy)
	}
	// Rūta was invited first, but Ona joined before her; Kazys left.
	invite(t, client, session, ruta)
	joinSession(t, client, session, kazys)
	changeParticipation(client, kazys, session, "leave").AssertOK()
	joinSession(t, client, session, ona)
	if err := actions.AcceptSessionInvitation(client.Context(), ruta.ID, session.ID); err != nil {
		t.Fatal(err)
	}
	// The test's transaction has one time for all of them.
	if _, err := db.Exec(client.Context(), "update session_participants set responded_at = responded_at + interval '1 hour' where user_id = ?", ruta.ID); err != nil {
		t.Fatal(err)
	}

	deleteAccount(t, client, jonas)

	details := findSession(t, client, ona, session.ID)
	if !details.IsOwnedBy(ona.ID) {
		t.Errorf("the owner is %v, want Ona", details.OwnerID)
	}
	// It hadn't started, so nobody trained with Jonas in it.
	if details.DeletedParticipantCount != 0 {
		t.Errorf("%d deleted participants in a planned session, want none", details.DeletedParticipantCount)
	}
	// The new owner can do what owners do.
	if _, err := actions.ChangeSessionStatus(client.Context(), ona.ID, session.ID, models.SessionCancelled); err != nil {
		t.Error(err)
	}
	deleteAccount(t, client, ona)
	if !findSession(t, client, ruta, session.ID).IsOwnedBy(ruta.ID) {
		t.Error("a second deletion didn't pass the session on to Rūta")
	}
}

func TestASessionNobodyElseJoinedIsDeleted(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona := logging.jonas, logging.ruta, logging.ona
	logSet(t, client, jonas, logging.exercise, jonas, "100", 5)
	changeParticipation(client, ruta, logging.session, "leave").AssertOK()

	deleteAccount(t, client, jonas)

	client.AssertDatabaseEmpty("gym_sessions")
	client.AssertDatabaseEmpty("session_sets")
	assertPropCount(t, client.ActingAs(&ona).Get("/en/sessions?tab=invitations"), "invitations", 0)
}

func TestASessionSomeoneLoggedInBeforeLeavingStaysTheirs(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona, session := logging.jonas, logging.ruta, logging.ona, logging.session
	title := "Jonas and friends"
	if _, err := actions.UpdateSessionDetails(client.Context(), jonas.ID, session.ID, actions.SessionFields{Title: &title, Location: &title}); err != nil {
		t.Fatal(err)
	}
	logSet(t, client, ruta, logging.exercise, ruta, "50", 5)
	changeParticipation(client, ruta, session, "leave").AssertOK()
	before := readHistory(t, client, ruta)

	deleteAccount(t, client, jonas)

	if after := readHistory(t, client, ruta); after != before {
		t.Errorf("Rūta's history changed from\n%s\nto\n%s", before, after)
	}
	client.AssertDatabaseHas("gym_sessions", db.Values{"id": session.ID, "owner_id": nil, "title": nil, "location": nil})
	assertInviteStatus(t, client, session, ona, models.InviteRemoved)
	// Still nobody's to open.
	for _, user := range []models.User{ruta, ona} {
		client.ActingAs(&user).Get("/en/sessions/" + session.ID.String()).AssertNotFound()
		changeParticipation(client, user, session, "accept").AssertNotFound()
	}
	// And gone from the database with the last person who logged in it.
	deleteAccount(t, client, ruta)
	client.AssertDatabaseEmpty("gym_sessions")
}

func TestOpenPagesHearOfADeletionWithoutWhoItWas(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona, petras := logging.jonas, logging.ruta, logging.ona, logging.petras
	if _, err := actions.SendBuddyRequest(client.Context(), petras.ID, jonas.ID); err != nil {
		t.Fatal(err)
	}
	broadcasts := broadcasttest.New(client)

	deleteAccount(t, client, jonas)

	recorded := broadcasts.Broadcasted[events.BuddyAccountDeleted]()
	if len(recorded) != 1 {
		t.Fatalf("%d broadcasts to the buddies, want 1", len(recorded))
	}
	for _, user := range []models.User{ruta, ona, petras} {
		if !slices.Contains(recorded[0].Channels, events.UserChannel(formatUserID(user))) {
			t.Errorf("%s doesn't hear that the account is gone", user.Name)
		}
	}
	if len(recorded[0].Channels) != 3 {
		t.Errorf("it went to %v, want only the three connections", recorded[0].Channels)
	}
	changes := describeSessionChanges(t, broadcasts, logging.session, nil)
	if !slices.Equal(changes, []string{"participants by nobody"}) {
		t.Errorf("session changes = %v", changes)
	}
}

func TestTheOwnerOnlyChangesWhenTheirAccountIsDeleted(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	ctx := client.Context()

	assertSQLState(t, trySQL(ctx, "update gym_sessions set owner_id = ? where id = ?", logging.ruta.ID, logging.session.ID), "GS001")
	assertSQLState(t, trySQL(ctx, "update gym_sessions set owner_id = null where id = ?", logging.session.ID), "GS001")
	assertSQLState(t, trySQL(ctx, "update session_participants set role = 'owner', invited_by = null where user_id = ?", logging.ruta.ID), "GS003")
	// Deleting an owner without the action never takes the session along.
	if err := trySQL(ctx, "delete from users where id = ?", logging.jonas.ID); err == nil {
		t.Error("a session's owner was deleted from under it")
	}
}

func TestDeletingAnAccountNeedsTheTypedWord(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	path := "/actions/account/delete"

	for _, body := range []map[string]any{nil, {}, {"confirmation": ""}, {"confirmation": "yes"}, {"confirmation": "DELETE it"}} {
		client.ActingAs(&ruta).PostJSON(path, body).AssertUnprocessable()
	}
	client.AssertModelExists(&ruta)

	// Either language's word, however the keyboard capitalised it.
	for _, word := range []string{"DELETE", "TRINTI", " Trinti "} {
		client.Travel(time.Minute)
		user := createUser(client, "Jonas")
		client.ActingAs(&user).PostJSON(path, map[string]any{"confirmation": word}).
			AssertExactJSON(map[string]any{"ok": true, "data": nil})
		client.AssertModelMissing(&user)
	}
	client.AssertModelExists(&ruta)
}

func TestADeletedUserIsSignedOutEverywhereAndCanStartOver(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"SESSION_DRIVER": "database"}))
	signIn := func(browser *laraveltest.Client) {
		browser.FakeSocial(social.Google, googleProfile("ruta@example.com")).Get("/auth/google/callback").AssertRedirect("/lt/dashboard")
	}
	phone, laptop := client.NewBrowser(), client.NewBrowser()
	signIn(phone)
	signIn(laptop)
	laptop.Get("/lt/dashboard").AssertOK()
	firstID, err := db.SelectOne[int64](client.Context(), "select id from users")
	if err != nil {
		t.Fatal(err)
	}

	phone.PostJSON("/actions/account/delete", map[string]any{"confirmation": "TRINTI"}).AssertOK()

	client.AssertDatabaseEmpty("users")
	if signedIn := countRows(t, client, "select count(*) from sessions where user_id is not null"); signedIn != 0 {
		t.Errorf("%d signed-in sessions are left", signedIn)
	}
	for _, browser := range []*laraveltest.Client{phone, laptop} {
		browser.WithoutRedirects().Get("/lt/dashboard").AssertRedirectContains("sign-in")
		browser.GetJSON("/actions/account/export").AssertUnauthorized()
	}

	signIn(laptop)
	secondID, err := db.SelectOne[int64](client.Context(), "select id from users")
	if err != nil {
		t.Fatal(err)
	}
	if secondID == firstID {
		t.Error("signing in again brought the deleted account back")
	}
}

func TestDeletingAnAccountTwiceSucceeds(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")

	deleteAccount(t, client, ruta)
	deleteAccount(t, client, ruta)

	client.AssertDatabaseEmpty("users")
}

func TestExercisesOfADeletedUserAreNotTheApps(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	jonas, ruta := createUser(client, "Jonas"), createUser(client, "Rūta")
	squat := createExercise(t, client, jonas, "Landmine squat", nil)
	seededID, err := db.SelectOne[uuid.UUID](client.Context(), "select id from exercises where popular_rank = 1")
	if err != nil {
		t.Fatal(err)
	}

	deleteAccount(t, client, jonas)

	for exerciseID, isSeeded := range map[uuid.UUID]bool{squat.ID: false, seededID: true} {
		view := viewExercise(t, client, ruta, exerciseID, "en").Data
		if view.CreatorName != nil || view.IsSeeded != isSeeded {
			t.Errorf("%s: creator %v, seeded %t, want none and %t", view.DisplayName, view.CreatorName, view.IsSeeded, isSeeded)
		}
	}
}

func TestDeletingTheBusiestAccountIsQuick(t *testing.T) {
	client := tests.New(t).Seed("demo-load")
	lifter, err := db.SelectOne[models.User](client.Context(), "select * from users where email = 'demo@example.com'")
	if err != nil {
		t.Fatal(err)
	}
	countOtherSets := func() int64 {
		return countRows(t, client, "select count(*) from session_sets where user_id <> ?", lifter.ID)
	}
	otherSets := countOtherSets()
	started := time.Now()
	export, err := actions.ExportAccount(client.Context(), lifter, "lt")
	if err != nil {
		t.Fatal(err)
	}
	exported := time.Now()

	deleteAccount(t, client, lifter)

	t.Logf("exporting %d sessions took %s, deleting them %s", len(export.Sessions), exported.Sub(started), time.Since(exported))
	// The epic allows a minute; a request shouldn't take that long.
	if duration := time.Since(exported); duration > 10*time.Second {
		t.Errorf("the deletion took %s", duration)
	}
	if left := countOtherSets(); left != otherSets {
		t.Errorf("others have %d sets, had %d", left, otherSets)
	}
}

func TestPersonalDataInTechnicalTablesExpires(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	for id, age := range map[string]time.Duration{"idle": 3 * time.Hour, "recent": time.Hour} {
		if err := trySQL(ctx, "insert into sessions (id, payload, last_activity) values (?, '', ?)", id, client.Now().UTC().Add(-age)); err != nil {
			t.Fatal(err)
		}
	}
	for id, age := range map[string]time.Duration{"old": 8 * 24 * time.Hour, "new": 6 * 24 * time.Hour} {
		if err := trySQL(ctx, "insert into failed_jobs (job_id, connection, queue, payload, error, failed_at) values (?, 'database', 'default', '{}', '', ?)", id, client.Now().UTC().Add(-age)); err != nil {
			t.Fatal(err)
		}
	}

	if err := client.Tick("prune-personal-data"); err != nil {
		t.Fatal(err)
	}

	client.AssertDatabaseCount("sessions", 1).AssertDatabaseHas("sessions", db.Values{"id": "recent"})
	client.AssertDatabaseCount("failed_jobs", 1).AssertDatabaseHas("failed_jobs", db.Values{"job_id": "new"})
}

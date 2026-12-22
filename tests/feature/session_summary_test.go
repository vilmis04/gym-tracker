package feature_test

import (
	"net/url"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/numeric"
	"go.laravel.com/pagination"
	"go.laravel.com/webtest"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// A participant's summary of a session (E09-T01): actions.ViewSessionSummary.
// Its metrics run against the shared cases in exercise_progress_test.go.

func viewSummary(t *testing.T, client *laraveltest.Client, reader, user models.User, session models.GymSession) actions.SessionSummary {
	t.Helper()

	summary, err := actions.ViewSessionSummary(client.Context(), reader.ID, user.ID, session.ID, "en")
	if err != nil {
		t.Fatal(err)
	}

	return summary
}

func summaryPage(client *laraveltest.Client, reader models.User, session models.GymSession, participant string) *webtest.Response {
	return client.ActingAs(&reader).Get("/en/progress/session/" + session.ID.String() + "?" + url.Values{"participant": {participant}}.Encode())
}

func TestTheSummaryPageShowsTheChosenParticipant(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona, petras, session := logging.jonas, logging.ruta, logging.ona, logging.petras, logging.session
	pastSession(t, client, jonas, nil, logging.exercise.ExerciseID, time.Now().UTC().Add(-24*time.Hour), pastLog{
		sets: map[*models.User][]string{&jonas: {"60×8"}},
	})
	logWrittenSets(t, client, jonas, logging.exercise, []string{"62.5×8", "62.5×7"})
	logWrittenSets(t, client, ruta, logging.exercise, []string{"40×8"})
	changeStatus(t, client, jonas, session, models.SessionCompleted)

	summaryPage(client, jonas, session, "").
		AssertOK().
		AssertInertia("SessionSummary").
		AssertProp("session.id", session.ID.String()).
		AssertProp("summary.userId", formatUserID(jonas)).
		AssertProp("summary.totals.setCount", 2).
		AssertProp("summary.totals.volumeKg", "937.50").
		AssertProp("summary.totals.recordCount", 1).
		AssertProp("summary.exercises.0.exercise.displayName", "Belt squat").
		AssertProp("summary.exercises.0.change.topSetWeightKg", "2.50")
	// The same session, as Rūta did it: her first time.
	summaryPage(client, jonas, session, formatUserID(ruta)).
		AssertOK().
		AssertProp("summary.userId", formatUserID(ruta)).
		AssertProp("summary.totals.volumeKg", "320.00").
		AssertProp("summary.exercises.0.previousAttempt", nil).
		AssertProp("summary.exercises.0.change", nil)
	// Whoever reads it sees their own first.
	summaryPage(client, ruta, session, "").AssertProp("summary.userId", formatUserID(ruta))

	// Neither an invitee nor a stranger reads it, whoever it's about.
	for _, reader := range []models.User{ona, petras} {
		for _, participant := range []models.User{reader, jonas} {
			summaryPage(client, reader, session, formatUserID(participant)).AssertNotFound()
		}
		summaryPage(client, reader, session, "").AssertNotFound()
	}
	for _, participant := range []string{formatUserID(ona), formatUserID(petras), "0", "-1", "jonas"} {
		summaryPage(client, jonas, session, participant).AssertNotFound()
	}
	client.ActingAs(&jonas).Get("/en/progress/session/" + uuid.New().String()).AssertNotFound()
	client.ActingAs(&jonas).Get("/en/progress/session/not-a-session").AssertNotFound()
	client.NewBrowser().Get("/en/progress/session/" + session.ID.String()).AssertRedirect("/sign-in")
}

// The acceptance criterion's fixture test for the numbers of the page and of
// History: six months of three lifters' sets, added up here by themselves.
func TestTotalsMatchTheLoggedSetsOfTheDemoSeed(t *testing.T) {
	client := tests.New(t).Seed("demo")
	users, err := db.Select[models.User](client.Context(), "select * from users order by id")
	if err != nil {
		t.Fatal(err)
	}
	type loggedTotals struct {
		SessionID     uuid.UUID
		ExerciseCount int
		SetCount      int
		TotalReps     int
		VolumeKg      numeric.Decimal
	}

	var recordCount int
	for _, user := range users {
		logged, err := db.Select[loggedTotals](client.Context(), `
			select session.id as session_id, count(distinct logged.exercise_id) as exercise_count,
				count(*) as set_count, sum(logged.reps) as total_reps, sum(logged.weight_kg * logged.reps) as volume_kg
			from session_sets as logged
			join gym_sessions as session on session.id = logged.session_id and session.status = 'completed'
			where logged.user_id = ? and is_session_member(session.id, logged.user_id)
			group by session.id`, user.ID)
		if err != nil {
			t.Fatal(err)
		}
		results := map[uuid.UUID]actions.SessionResults{}
		page := pagination.Page{Size: 1000}
		history, err := actions.ListSessionHistory(client.Context(), user.ID, page)
		if err != nil {
			t.Fatal(err)
		}
		for _, item := range history.Items() {
			results[item.ID] = *item.Results
		}
		if len(logged) < 20 {
			t.Fatalf("%s logged in %d sessions, want more", user.Name, len(logged))
		}
		for _, want := range logged {
			got := viewSummary(t, client, user, user, models.GymSession{ID: want.SessionID}).Totals
			if got.ExerciseCount != want.ExerciseCount || got.SetCount != want.SetCount ||
				got.TotalReps != want.TotalReps || !got.VolumeKg.Equal(want.VolumeKg) {
				t.Errorf("%s's totals of %v are %+v, want %+v", user.Name, want.SessionID, got, want)
			}
			if row := results[want.SessionID]; row.ExerciseCount != got.ExerciseCount || row.RecordCount != got.RecordCount {
				t.Errorf("%s's History has %+v for %v, the summary %+v", user.Name, row, want.SessionID, got)
			}
			recordCount += got.RecordCount
		}
	}
	if recordCount == 0 {
		t.Error("the demo seed has no records to compare")
	}
}

func TestHistoryAndHomeShowTheReadersOwnResults(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, session := logging.jonas, logging.ruta, logging.session
	squat := logging.exercise.ExerciseID
	now := time.Now().UTC().Truncate(time.Second)
	first := pastSession(t, client, jonas, nil, squat, now.Add(-48*time.Hour), pastLog{
		sets: map[*models.User][]string{&jonas: {"60×8"}},
	})
	logWrittenSets(t, client, jonas, logging.exercise, []string{"65×8"})
	changeStatus(t, client, jonas, session, models.SessionCompleted)
	startSessionAt(t, client, session, now.Add(-24*time.Hour))
	cancelled := createSession(t, client, jonas, models.SessionActive)
	logWrittenSets(t, client, jonas, addSessionExercise(t, client, jonas, cancelled, squat), []string{"70×8"})
	changeStatus(t, client, jonas, cancelled, models.SessionCancelled)
	active := createSession(t, client, jonas, models.SessionActive)

	history := sessionsPage(client, jonas, url.Values{"tab": {"history"}})
	for index, want := range []struct {
		session                    models.GymSession
		exerciseCount, recordCount int
	}{{cancelled, 1, 0}, {session, 1, 1}, {first, 1, 0}} {
		row := history.Prop[historyPage]("history").Data[index]
		if row.ID != want.session.ID.String() || row.Results == nil ||
			row.Results.ExerciseCount != want.exerciseCount || row.Results.RecordCount != want.recordCount {
			t.Errorf("History's row %d is %+v (%+v), want %+v", index, row, row.Results, want)
		}
	}
	history.AssertProp("upcoming.0.id", active.ID.String()).AssertProp("upcoming.0.results", nil)

	// The last completed one, not the cancelled one after it.
	homePage(client, jonas).
		AssertProp("lastSession.id", session.ID.String()).
		AssertProp("lastSession.results.recordCount", 1)
	// Rūta was in it but logged nothing.
	homePage(client, ruta).
		AssertProp("lastSession.id", session.ID.String()).
		AssertProp("lastSession.results.exerciseCount", 0)
	homePage(client, logging.petras).AssertProp("lastSession", nil)
}

func TestASessionSummaryComparesWithTheAttemptBefore(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	squat := logging.exercise.ExerciseID
	press := createExercise(t, client, jonas, "Landmine press", nil)
	row := createExercise(t, client, jonas, "Ring row", nil)
	untouched := createExercise(t, client, jonas, "Neck curl", nil)
	now := time.Now().UTC().Truncate(time.Second)

	// Jonas squatted twice before; the session a day later isn't what an
	// older one compares with.
	pastSession(t, client, jonas, nil, squat, now.Add(-14*24*time.Hour), pastLog{
		sets: map[*models.User][]string{&jonas: {"60×8"}},
	})
	before := pastSession(t, client, jonas, nil, squat, now.Add(-7*24*time.Hour), pastLog{
		sets: map[*models.User][]string{&jonas: {"55×8", "55×6"}},
	})
	pastSession(t, client, jonas, nil, squat, now.Add(24*time.Hour), pastLog{
		sets: map[*models.User][]string{&jonas: {"100×5"}},
	})
	pastSession(t, client, jonas, nil, row.ID, now.Add(-7*24*time.Hour), pastLog{
		sets: map[*models.User][]string{&jonas: {"0×10"}},
	})

	session := logging.session
	inPress := addSessionExercise(t, client, jonas, session, press.ID)
	inRow := addSessionExercise(t, client, jonas, session, row.ID)
	addSessionExercise(t, client, jonas, session, untouched.ID)
	logWrittenSets(t, client, jonas, logging.exercise, []string{"62.5×5", "62.5×5", "50×13"})
	logWrittenSets(t, client, jonas, inPress, []string{"30×10"})
	logWrittenSets(t, client, jonas, inRow, []string{"0×8"})
	logWrittenSets(t, client, ruta, logging.exercise, []string{"40×8"})
	if _, err := actions.SaveSessionExerciseNote(client.Context(), jonas.ID, inPress.ID, jonas.ID, "Slow"); err != nil {
		t.Fatal(err)
	}
	changeStatus(t, client, jonas, session, models.SessionCompleted)
	startSessionAt(t, client, session, now)

	summary := viewSummary(t, client, jonas, jonas, session)
	if summary.UserID != formatUserID(jonas) || !summary.StartedAt.Equal(now) || summary.CompletedAt.Sub(*summary.StartedAt) != time.Hour {
		t.Errorf("summary is of %s from %v to %v, want Jonas's hour from %v", summary.UserID, summary.StartedAt, summary.CompletedAt, now)
	}
	// The squat's sets twice at 62.5 × 5, 50 × 13, the press' and the row's.
	if got, want := toJSON(t, summary.Totals), `{"exerciseCount":3,"setCount":5,"totalReps":41,"volumeKg":"1575.00","recordCount":1}`; got != want {
		t.Errorf("totals are %s, want %s", got, want)
	}
	if len(summary.Exercises) != 3 {
		t.Fatalf("summary has %d exercises, want 3 (none for the one without sets)", len(summary.Exercises))
	}

	squatted, pressed, rowed := summary.Exercises[0], summary.Exercises[1], summary.Exercises[2]
	if squatted.Exercise.DisplayName != "Belt squat" || squatted.SessionExerciseID != logging.exercise.ID {
		t.Errorf("the first exercise is %q (%v)", squatted.Exercise.DisplayName, squatted.SessionExerciseID)
	}
	// 62.5 × 5 beats 60 kg, not 60 × 8's estimated 76 kg.
	assertAttempts(t, "the squat", []actions.ExerciseAttempt{squatted.ExerciseAttempt}, "62.50×5 62.50×5 50.00×13 (weight)")
	if squatted.PreviousAttempt == nil || squatted.PreviousAttempt.SessionID != before.ID {
		t.Fatalf("the squat compares with %+v, want session %v", squatted.PreviousAttempt, before.ID)
	}
	if got, want := toJSON(t, squatted.Change), `{"topSetWeightKg":"7.50","topSetReps":-3,"bestEstimatedOneRepMaxKg":"3.25","volumeKg":"505.00","totalReps":9,"maxReps":5}`; got != want {
		t.Errorf("the squat's change is %s, want %s", got, want)
	}
	if pressed.PreviousAttempt != nil || pressed.Change != nil || len(pressed.Records) != 0 {
		t.Errorf("the first press compares with %+v (%+v, %v)", pressed.PreviousAttempt, pressed.Change, pressed.Records)
	}
	if pressed.Note == nil || *pressed.Note != "Slow" || squatted.Note != nil {
		t.Errorf("notes are %v and %v, want only the press'", squatted.Note, pressed.Note)
	}
	if got, want := toJSON(t, rowed.Change), `{"topSetWeightKg":"0.00","topSetReps":-2,"bestEstimatedOneRepMaxKg":null,"volumeKg":"0.00","totalReps":-2,"maxReps":-2}`; got != want {
		t.Errorf("the row's change is %s, want %s", got, want)
	}

	// Rūta's, as Jonas reads it: her sets only, for the first time.
	of := viewSummary(t, client, jonas, ruta, session)
	if len(of.Exercises) != 1 || of.Totals.SetCount != 1 || of.Exercises[0].PreviousAttempt != nil {
		t.Errorf("Rūta's summary is %+v", of)
	}
}

func TestOnlyParticipantsReadASessionSummary(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona, petras, session := logging.jonas, logging.ruta, logging.ona, logging.petras, logging.session
	logWrittenSets(t, client, jonas, logging.exercise, []string{"60×8"})
	logWrittenSets(t, client, ruta, logging.exercise, []string{"40×8"})
	view := func(reader, user models.User, sessionID uuid.UUID) error {
		_, err := actions.ViewSessionSummary(client.Context(), reader.ID, user.ID, sessionID, "en")
		return err
	}

	assertError(t, view(ruta, jonas, session.ID), nil)
	assertError(t, view(petras, jonas, session.ID), actions.ErrSessionNotFound)
	assertError(t, view(petras, petras, session.ID), actions.ErrSessionNotFound)
	assertError(t, view(jonas, jonas, uuid.New()), actions.ErrSessionNotFound)
	assertError(t, view(ona, jonas, session.ID), actions.ErrNotSessionMember)
	assertError(t, view(jonas, ona, session.ID), actions.ErrParticipantNotFound)
	assertError(t, view(jonas, petras, session.ID), actions.ErrParticipantNotFound)

	if err := actions.LeaveSession(client.Context(), ruta.ID, session.ID); err != nil {
		t.Fatal(err)
	}
	assertError(t, view(jonas, ruta, session.ID), actions.ErrParticipantNotFound)
	assertError(t, view(ruta, ruta, session.ID), actions.ErrSessionNotFound)
}

func TestSummariesOfUnfinishedAndCancelledSessions(t *testing.T) {
	client := tests.New(t)
	jonas := createUser(client, "Jonas")
	squat := createExercise(t, client, jonas, "Belt squat", nil)
	pastSession(t, client, jonas, nil, squat.ID, time.Now().UTC().Add(-24*time.Hour), pastLog{
		sets: map[*models.User][]string{&jonas: {"60×8"}},
	})

	planned := createSession(t, client, jonas, models.SessionPlanned)
	empty := viewSummary(t, client, jonas, jonas, planned)
	if got, want := toJSON(t, empty), `{"userId":"`+formatUserID(jonas)+`","startedAt":null,"completedAt":null,`+
		`"totals":{"exerciseCount":0,"setCount":0,"totalReps":0,"volumeKg":"0.00","recordCount":0},"exercises":[]}`; got != want {
		t.Errorf("a planned session's summary is %s, want %s", got, want)
	}

	cancelled := createSession(t, client, jonas, models.SessionActive)
	logWrittenSets(t, client, jonas, addSessionExercise(t, client, jonas, cancelled, squat.ID), []string{"65×8"})
	changeStatus(t, client, jonas, cancelled, models.SessionCancelled)
	summary := viewSummary(t, client, jonas, jonas, cancelled)
	if summary.Totals.SetCount != 1 || summary.Totals.RecordCount != 1 || summary.Exercises[0].PreviousAttempt == nil {
		t.Errorf("a cancelled session's summary is %+v", summary)
	}
	assertAttempts(t, "after cancelling", viewProgress(t, client, jonas, jonas, squat.ID, actions.ProgressPeriod{}), "60.00×8")
}

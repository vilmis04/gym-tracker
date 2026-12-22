package feature_test

import (
	"testing"
	"time"

	"go.laravel.com/laraveltest"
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

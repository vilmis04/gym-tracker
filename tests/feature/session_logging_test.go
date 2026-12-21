package feature_test

import (
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/numeric"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// What members log in a session (E08-T01) is authorized in
// actions/session_logging.go; the triggers of the session logging migration
// hold the same rules for any writer. These tests stand in for the epic's
// RLS tests: the actions first, then the database on its own.

func addSessionExercise(t *testing.T, client *laraveltest.Client, user models.User, session models.GymSession, exerciseID uuid.UUID) models.SessionExercise {
	t.Helper()

	sessionExercise, err := actions.AddSessionExercise(client.Context(), user.ID, session.ID, exerciseID)
	if err != nil {
		t.Fatal(err)
	}

	return sessionExercise
}

func setValues(weightKg string, reps int) actions.SetValues {
	return actions.SetValues{WeightKg: numeric.MustParse(weightKg), Reps: reps}
}

// logSet has user type a set of participant's.
func logSet(t *testing.T, client *laraveltest.Client, user models.User, sessionExercise models.SessionExercise, participant models.User, weightKg string, reps int) models.SessionSet {
	t.Helper()

	set, err := actions.LogSet(client.Context(), user.ID, sessionExercise.ID, participant.ID, setValues(weightKg, reps))
	if err != nil {
		t.Fatal(err)
	}

	return set
}

// actAs makes the test's later raw SQL write as user, as the actions do, to
// test the triggers on their own. A nil user clears it.
func actAs(t *testing.T, client *laraveltest.Client, user *models.User) {
	t.Helper()

	actingUserID := ""
	if user != nil {
		actingUserID = strconv.FormatInt(user.ID, 10)
	}
	if _, err := db.Exec(client.Context(), "select set_config('app.acting_user_id', ?, true)", actingUserID); err != nil {
		t.Fatal(err)
	}
}

// insertSet writes a set with raw SQL, as a client bypassing the actions
// would, sending its own recorded_by (and a wrong session and exercise).
func insertSet(client *laraveltest.Client, sessionExercise models.SessionExercise, participant, recordedBy models.User) error {
	_, err := db.Exec(client.Context(), `
		insert into session_sets (id, session_exercise_id, session_id, exercise_id, user_id, set_number, weight_kg, reps, recorded_by)
		values (?, ?, ?, ?, ?, 7, 50, 5, ?)`,
		uuid.New(), sessionExercise.ID, uuid.New(), uuid.New(), participant.ID, recordedBy.ID)

	return err
}

func listSessionLog(t *testing.T, client *laraveltest.Client, user models.User, session models.GymSession) []actions.LoggedExercise {
	t.Helper()

	logged, err := actions.ListSessionLog(client.Context(), user.ID, session.ID)
	if err != nil {
		t.Fatal(err)
	}

	return logged
}

// loggedSets is "user:number:weight×reps" for each set of the session's log.
func loggedSets(t *testing.T, client *laraveltest.Client, reader models.User, session models.GymSession) []string {
	t.Helper()

	var sets []string
	for _, exercise := range listSessionLog(t, client, reader, session) {
		for _, set := range exercise.Sets {
			sets = append(sets, describeSet(set))
		}
	}

	return sets
}

func describeSet(set models.SessionSet) string {
	return strconv.FormatInt(set.UserID, 10) + ":" + strconv.Itoa(set.SetNumber) + ":" + set.WeightKg.String() + "×" + strconv.Itoa(set.Reps)
}

func setNumbersAndReps(t *testing.T, client *laraveltest.Client, sessionExercise models.SessionExercise, user models.User) []string {
	t.Helper()

	rows, err := db.Select[string](client.Context(), `
		select set_number || ':' || reps from session_sets
		where session_exercise_id = ? and user_id = ? order by set_number`,
		sessionExercise.ID, user.ID)
	if err != nil {
		t.Fatal(err)
	}

	return rows
}

// loggingSession is an active session of Jonas with Rūta in it, Ona only
// invited and Petras outside it (no buddy of anyone), and an exercise in it.
type loggingSession struct {
	jonas, ruta, ona, petras models.User
	session                  models.GymSession
	exercise                 models.SessionExercise
}

func startLoggingSession(t *testing.T, client *laraveltest.Client) loggingSession {
	t.Helper()

	jonas, ruta, ona, petras := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona"), createUser(client, "Petras")
	makeBuddies(t, client, jonas, ruta)
	makeBuddies(t, client, jonas, ona)
	session := createSession(t, client, jonas, models.SessionActive)
	joinSession(t, client, session, ruta)
	invite(t, client, session, ona)
	squat := createExercise(t, client, jonas, "Belt squat", nil)

	return loggingSession{
		jonas: jonas, ruta: ruta, ona: ona, petras: petras,
		session:  session,
		exercise: addSessionExercise(t, client, jonas, session, squat.ID),
	}
}

func TestOnlyMembersReadAndWriteLoggedData(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona, petras := logging.jonas, logging.ruta, logging.ona, logging.petras
	ctx := client.Context()

	// Any member logs for any member (D2).
	forJonas := logSet(t, client, ruta, logging.exercise, jonas, "100", 5)
	logSet(t, client, jonas, logging.exercise, ruta, "60", 8)
	if forJonas.RecordedBy == nil || *forJonas.RecordedBy != ruta.ID || forJonas.UserID != jonas.ID || forJonas.SessionID != logging.session.ID {
		t.Errorf("Rūta's set for Jonas is %+v", forJonas)
	}
	want := []string{describeSet(forJonas), strconv.FormatInt(ruta.ID, 10) + ":1:60.00×8"}
	slices.Sort(want)
	for _, member := range []models.User{jonas, ruta} {
		got := loggedSets(t, client, member, logging.session)
		slices.Sort(got)
		if !slices.Equal(got, want) {
			t.Errorf("%s reads %q, want %q", member.Name, got, want)
		}
	}

	// An invitee sees the session but neither reads nor writes its log;
	// anyone else doesn't learn it exists.
	for _, outsider := range []struct {
		user models.User
		want error
	}{{ona, actions.ErrNotSessionMember}, {petras, actions.ErrSessionNotFound}} {
		_, err := actions.ListSessionLog(ctx, outsider.user.ID, logging.session.ID)
		assertError(t, err, outsider.want)
		_, err = actions.AddSessionExercise(ctx, outsider.user.ID, logging.session.ID, createExercise(t, client, outsider.user, "Plank "+outsider.user.Name, nil).ID)
		assertError(t, err, outsider.want)
		_, err = actions.LogSet(ctx, outsider.user.ID, logging.exercise.ID, outsider.user.ID, setValues("10", 10))
		assertError(t, err, outsider.want)
		_, err = actions.UpdateSet(ctx, outsider.user.ID, forJonas.ID, setValues("10", 10))
		assertError(t, err, outsider.want)
		assertError(t, actions.DeleteSet(ctx, outsider.user.ID, forJonas.ID), outsider.want)
		_, err = actions.SaveSessionExerciseNote(ctx, outsider.user.ID, logging.exercise.ID, jonas.ID, "Seat 4")
		assertError(t, err, outsider.want)
		assertError(t, actions.RemoveSessionExercise(ctx, outsider.user.ID, logging.exercise.ID), outsider.want)
	}
	client.AssertDatabaseCount("session_sets", 2)
	client.AssertDatabaseCount("session_exercises", 1)

	// Unknown rows are not found.
	_, err := actions.LogSet(ctx, jonas.ID, uuid.New(), jonas.ID, setValues("10", 10))
	assertError(t, err, actions.ErrSessionExerciseNotFound)
	assertError(t, actions.DeleteSet(ctx, jonas.ID, uuid.New()), actions.ErrSetNotFound)

	// The database refuses a non-member on its own.
	actAs(t, client, &petras)
	assertSQLState(t, insertSet(client, logging.exercise, jonas, jonas), "GS005")
	_, err = db.Exec(ctx, "delete from session_sets where id = ?", forJonas.ID)
	assertSQLState(t, err, "GS005")
}

func TestSetsAndNotesAreLoggedOnlyForAcceptedParticipants(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	ctx := client.Context()

	for _, participant := range []models.User{logging.ona, logging.petras} {
		_, err := actions.LogSet(ctx, logging.jonas.ID, logging.exercise.ID, participant.ID, setValues("40", 10))
		assertError(t, err, actions.ErrParticipantNotMember)
		_, err = actions.SaveSessionExerciseNote(ctx, logging.jonas.ID, logging.exercise.ID, participant.ID, "Seat 4")
		assertError(t, err, actions.ErrParticipantNotMember)
	}
	client.AssertDatabaseEmpty("session_sets")
	client.AssertDatabaseEmpty("session_exercise_notes")

	actAs(t, client, &logging.jonas)
	assertSQLState(t, insertSet(client, logging.exercise, logging.ona, logging.jonas), "GS005")
}

// The epic's uid(): whoever the action runs as is added_by, recorded_by and
// updated_by, and session_id and set_number come from the database, whatever
// a writer sends.
func TestWhoRecordedADataRowIsAlwaysTheActingUser(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	ctx := client.Context()
	if logging.exercise.AddedBy == nil || *logging.exercise.AddedBy != jonas.ID {
		t.Errorf("added_by = %v, want Jonas", logging.exercise.AddedBy)
	}

	actAs(t, client, &ruta)
	if err := insertSet(client, logging.exercise, ruta, jonas); err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseHas("session_sets", db.Values{
		"user_id": ruta.ID, "recorded_by": ruta.ID, "session_id": logging.session.ID, "set_number": 1,
		"exercise_id": logging.exercise.ExerciseID,
	})
	_, err := db.Exec(ctx, "update session_sets set recorded_by = ?, reps = 6 where user_id = ?", jonas.ID, ruta.ID)
	if err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseHas("session_sets", db.Values{"user_id": ruta.ID, "recorded_by": ruta.ID, "reps": 6})
	_, err = db.Exec(ctx, "update session_sets set set_number = 2 where user_id = ?", ruta.ID)
	assertSQLState(t, err, "GS007")
	_, err = db.Exec(ctx, "update session_sets set exercise_id = ? where user_id = ?", uuid.New(), ruta.ID)
	assertSQLState(t, err, "GS007")
	_, err = db.Exec(ctx, `insert into session_exercise_notes (session_exercise_id, session_id, user_id, note, updated_by)
		values (?, ?, ?, 'Seat 4', ?)`, logging.exercise.ID, uuid.New(), ruta.ID, jonas.ID)
	if err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseHas("session_exercise_notes", db.Values{
		"user_id": ruta.ID, "updated_by": ruta.ID, "session_id": logging.session.ID,
	})

	// Editing someone's set or note makes the editor its recorder.
	setID, err := db.SelectOne[uuid.UUID](ctx, "select id from session_sets where user_id = ?", ruta.ID)
	if err != nil {
		t.Fatal(err)
	}
	edited, err := actions.UpdateSet(ctx, jonas.ID, setID, setValues("62.5", 6))
	if err != nil {
		t.Fatal(err)
	}
	if *edited.RecordedBy != jonas.ID || edited.SetNumber != 1 || edited.WeightKg.String() != "62.50" {
		t.Errorf("the edited set is %+v", edited)
	}
	note, err := actions.SaveSessionExerciseNote(ctx, jonas.ID, logging.exercise.ID, ruta.ID, "Seat 5")
	if err != nil {
		t.Fatal(err)
	}
	if *note.UpdatedBy != jonas.ID || note.UserID != ruta.ID || note.Note != "Seat 5" {
		t.Errorf("the edited note is %+v", note)
	}

	// Without an acting user nothing is written.
	actAs(t, client, nil)
	assertSQLState(t, insertSet(client, logging.exercise, ruta, ruta), "GS006")
}

func TestDeletingASetRenumbersTheRest(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	ctx := client.Context()
	var jonasSets []models.SessionSet
	for reps := 8; reps <= 10; reps++ {
		jonasSets = append(jonasSets, logSet(t, client, jonas, logging.exercise, jonas, "60", reps))
	}
	logSet(t, client, jonas, logging.exercise, ruta, "40", 12)
	logSet(t, client, jonas, logging.exercise, ruta, "40", 11)

	if err := actions.DeleteSet(ctx, ruta.ID, jonasSets[1].ID); err != nil {
		t.Fatal(err)
	}

	if got := setNumbersAndReps(t, client, logging.exercise, jonas); !slices.Equal(got, []string{"1:8", "2:10"}) {
		t.Errorf("Jonas's sets are %q, want 1:8 and 2:10", got)
	}
	if got := setNumbersAndReps(t, client, logging.exercise, ruta); !slices.Equal(got, []string{"1:12", "2:11"}) {
		t.Errorf("Rūta's sets are %q, want them untouched", got)
	}
	if next := logSet(t, client, jonas, logging.exercise, jonas, "60", 7); next.SetNumber != 3 {
		t.Errorf("the next set is number %d, want 3", next.SetNumber)
	}

	// Deleting several sets at once numbers what is left once.
	actAs(t, client, &jonas)
	if _, err := db.Exec(ctx, "delete from session_sets where user_id = ? and set_number in (1, 2)", jonas.ID); err != nil {
		t.Fatal(err)
	}
	if got := setNumbersAndReps(t, client, logging.exercise, jonas); !slices.Equal(got, []string{"1:7"}) {
		t.Errorf("Jonas's sets are %q, want 1:7", got)
	}
}

func TestWritesToACancelledOrLockedSessionFail(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()

	cancelled := startLoggingSession(t, client)
	set := logSet(t, client, cancelled.ruta, cancelled.exercise, cancelled.ruta, "50", 5)
	changeStatus(t, client, cancelled.jonas, cancelled.session, models.SessionCancelled)
	_, err := actions.LogSet(ctx, cancelled.ruta.ID, cancelled.exercise.ID, cancelled.ruta.ID, setValues("50", 5))
	assertError(t, err, actions.ErrSessionClosed)
	_, err = actions.UpdateSet(ctx, cancelled.ruta.ID, set.ID, setValues("55", 5))
	assertError(t, err, actions.ErrSessionClosed)

	ruta := cancelled.ruta
	locked := createSession(t, client, ruta, models.SessionActive)
	exercise := addSessionExercise(t, client, ruta, locked, createExercise(t, client, ruta, "Hip thrust", nil).ID)
	lockedSet := logSet(t, client, ruta, exercise, ruta, "80", 10)
	changeStatus(t, client, ruta, locked, models.SessionCompleted)
	backdateCompletion(t, client, locked, 8)

	_, err = actions.AddSessionExercise(ctx, ruta.ID, locked.ID, createExercise(t, client, ruta, "Glute bridge", nil).ID)
	assertError(t, err, actions.ErrSessionLocked)
	_, err = actions.LogSet(ctx, ruta.ID, exercise.ID, ruta.ID, setValues("80", 10))
	assertError(t, err, actions.ErrSessionLocked)
	_, err = actions.UpdateSet(ctx, ruta.ID, lockedSet.ID, setValues("85", 10))
	assertError(t, err, actions.ErrSessionLocked)
	assertError(t, actions.DeleteSet(ctx, ruta.ID, lockedSet.ID), actions.ErrSessionLocked)
	_, err = actions.SaveSessionExerciseNote(ctx, ruta.ID, exercise.ID, ruta.ID, "Too late")
	assertError(t, err, actions.ErrSessionLocked)
	assertError(t, actions.RemoveSessionExercise(ctx, ruta.ID, exercise.ID), actions.ErrSessionLocked)
	client.AssertDatabaseHas("session_sets", db.Values{"id": lockedSet.ID, "weight_kg": 80})

	// The database refuses on its own, both sessions.
	actAs(t, client, &ruta)
	assertSQLState(t, insertSet(client, exercise, ruta, ruta), "GS004")
	assertSQLState(t, insertSet(client, cancelled.exercise, ruta, ruta), "GS004")
	_, err = db.Exec(ctx, "update session_sets set reps = 1 where id = ?", lockedSet.ID)
	assertSQLState(t, err, "GS004")
}

func TestSetValuesAreChecked(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas := logging.jonas
	ctx := client.Context()

	for _, values := range []actions.SetValues{
		setValues("-0.5", 5), setValues("60", 0), setValues("60", 1000), setValues("10000", 5), setValues("62.555", 5),
	} {
		_, err := actions.LogSet(ctx, jonas.ID, logging.exercise.ID, jonas.ID, values)
		assertError(t, err, actions.ErrInvalidSetValues)
	}
	// Bodyweight and the limits are fine.
	logSet(t, client, jonas, logging.exercise, jonas, "0", 1)
	set := logSet(t, client, jonas, logging.exercise, jonas, "9999.99", 999)
	_, err := actions.UpdateSet(ctx, jonas.ID, set.ID, setValues("60", 0))
	assertError(t, err, actions.ErrInvalidSetValues)

	// The check constraints themselves.
	actAs(t, client, &jonas)
	for _, values := range []string{"-1, 5", "50, 0", "50, 1000"} {
		_, err := db.Exec(ctx, `insert into session_sets (id, session_exercise_id, user_id, weight_kg, reps)
			values (?, ?, ?, `+values+`)`, uuid.New(), logging.exercise.ID, jonas.ID)
		if db.FailureOf(err) != db.CheckViolation {
			t.Errorf("weight and reps %s: got %v, want a check violation", values, err)
		}
	}
}

func TestAnExerciseIsInASessionOnceInTheOrderItWasAdded(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	ctx := client.Context()
	press := addSessionExercise(t, client, ruta, logging.session, createExercise(t, client, ruta, "Landmine press", nil).ID)

	_, err := actions.AddSessionExercise(ctx, ruta.ID, logging.session.ID, logging.exercise.ExerciseID)
	assertError(t, err, actions.ErrExerciseAlreadyInSession)
	_, err = actions.AddSessionExercise(ctx, ruta.ID, logging.session.ID, uuid.New())
	assertError(t, err, actions.ErrExerciseNotFound)

	logged := listSessionLog(t, client, jonas, logging.session)
	if len(logged) != 2 || logged[0].ID != logging.exercise.ID || logged[1].ID != press.ID || press.Position != 2 {
		t.Fatalf("the session's exercises are %+v", logged)
	}
	if *press.AddedBy != ruta.ID {
		t.Errorf("added_by = %d, want Rūta", *press.AddedBy)
	}
}

func TestRemovingASessionExerciseRemovesItsSetsAndNotes(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	ctx := client.Context()
	logSet(t, client, ruta, logging.exercise, jonas, "100", 5)
	logSet(t, client, ruta, logging.exercise, ruta, "50", 5)
	if _, err := actions.SaveSessionExerciseNote(ctx, ruta.ID, logging.exercise.ID, ruta.ID, "Seat 4"); err != nil {
		t.Fatal(err)
	}

	if err := actions.RemoveSessionExercise(ctx, ruta.ID, logging.exercise.ID); err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseEmpty("session_exercises")
	client.AssertDatabaseEmpty("session_sets")
	client.AssertDatabaseEmpty("session_exercise_notes")
	assertError(t, actions.RemoveSessionExercise(ctx, ruta.ID, logging.exercise.ID), actions.ErrSessionExerciseNotFound)

	// What a former participant logged stays theirs (Q4): the exercise stays.
	exercise := addSessionExercise(t, client, jonas, logging.session, logging.exercise.ExerciseID)
	logSet(t, client, ruta, exercise, ruta, "50", 5)
	if err := actions.LeaveSession(ctx, ruta.ID, logging.session.ID); err != nil {
		t.Fatal(err)
	}
	assertError(t, actions.RemoveSessionExercise(ctx, jonas.ID, exercise.ID), actions.ErrFormerParticipantSets)
	client.AssertDatabaseHas("session_sets", db.Values{"user_id": ruta.ID})
}

func TestNotesAreTrimmedLimitedAndClearedWhenBlank(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	ctx := client.Context()
	save := func(note string) (*models.SessionExerciseNote, error) {
		return actions.SaveSessionExerciseNote(ctx, ruta.ID, logging.exercise.ID, jonas.ID, note)
	}

	saved, err := save("  Seat 4, narrow grip \n")
	if err != nil {
		t.Fatal(err)
	}
	if saved.Note != "Seat 4, narrow grip" || *saved.UpdatedBy != ruta.ID || saved.UserID != jonas.ID {
		t.Errorf("the note is %+v", saved)
	}

	// 1000 characters (not bytes) fit, 1001 don't.
	if _, err := save(strings.Repeat("ž", 1000)); err != nil {
		t.Fatal(err)
	}
	_, err = save(strings.Repeat("ž", 1001))
	assertError(t, err, actions.ErrNoteTooLong)
	client.AssertDatabaseCount("session_exercise_notes", 1)
	if notes := listSessionLog(t, client, ruta, logging.session)[0].Notes; len(notes) != 1 || notes[0].Note != strings.Repeat("ž", 1000) {
		t.Errorf("the log's notes are %+v", notes)
	}

	cleared, err := save("   ")
	if err != nil || cleared != nil {
		t.Fatalf("clearing the note answered %+v, %v", cleared, err)
	}
	client.AssertDatabaseEmpty("session_exercise_notes")
}

// The exercise_usage view is the user's logged sets: what the picker's
// "Recently used", the search tie-break and the library read (E06).
func TestExerciseUsageIsTheUsersLoggedSets(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	addSessionExercise(t, client, jonas, logging.session, createExercise(t, client, jonas, "Not done yet", nil).ID)
	logSet(t, client, ruta, logging.exercise, jonas, "100", 5)
	logSet(t, client, ruta, logging.exercise, jonas, "100", 5)

	type usage struct {
		UserID     int64     `db:"user_id"`
		ExerciseID uuid.UUID `db:"exercise_id"`
		UsedAt     time.Time `db:"used_at"`
	}
	rows, err := db.Select[usage](client.Context(), "select * from exercise_usage")
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 2 || rows[0].UserID != jonas.ID || rows[0].ExerciseID != logging.exercise.ExerciseID {
		t.Errorf("exercise_usage = %+v, want Jonas's two sets (whoever typed them), not the exercise without sets", rows)
	}
}

// Cascades skip the logging checks: deleting a user (E10-T05) takes their
// sets along even from a locked session, and keeps the sets they typed for
// others without a recorder.
func TestDeletingAUserIsNotRefusedByTheLoggingChecks(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	logSet(t, client, ruta, logging.exercise, ruta, "50", 5)
	forJonas := logSet(t, client, ruta, logging.exercise, jonas, "100", 5)
	changeStatus(t, client, jonas, logging.session, models.SessionCompleted)
	backdateCompletion(t, client, logging.session, 8)
	actAs(t, client, nil)

	if _, err := db.Exec(client.Context(), "delete from users where id = ?", ruta.ID); err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseCount("session_sets", 1)
	client.AssertDatabaseHas("session_sets", db.Values{"id": forJonas.ID, "recorded_by": nil, "set_number": 1})
}

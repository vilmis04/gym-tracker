package feature_test

import (
	"slices"
	"testing"

	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// The session page's exercise list (E08-T02): POST
// /actions/sessions/{id}/exercises (add), DELETE
// /actions/session-exercises/{id} (remove) and POST …/position (move), and
// the page's loggedExercises prop.

func addExerciseToSession(client *laraveltest.Client, user models.User, session models.GymSession, exerciseID string) *webtest.Response {
	return client.ActingAs(&user).PostJSON(sessionActionPath(session, "/exercises"), map[string]any{"exerciseId": exerciseID})
}

func sessionExercisePath(sessionExerciseID uuid.UUID, rest string) string {
	return "/actions/session-exercises/" + sessionExerciseID.String() + rest
}

func removeSessionExercise(client *laraveltest.Client, user models.User, sessionExerciseID uuid.UUID) *webtest.Response {
	return client.ActingAs(&user).DeleteJSON(sessionExercisePath(sessionExerciseID, ""))
}

func moveSessionExercise(client *laraveltest.Client, user models.User, sessionExerciseID uuid.UUID, position int) *webtest.Response {
	return client.ActingAs(&user).PostJSON(sessionExercisePath(sessionExerciseID, "/position"), map[string]any{"position": position})
}

// sessionExerciseNames is the reader's session page's exercise list, in order.
func sessionExerciseNames(t *testing.T, client *laraveltest.Client, reader models.User, session models.GymSession) []string {
	t.Helper()

	entries := sessionPage(client, reader, session).AssertOK().Prop[[]actions.SessionLogEntry]("loggedExercises")
	names := make([]string, 0, len(entries))
	for _, entry := range entries {
		names = append(names, entry.Exercise.DisplayName)
	}

	return names
}

func TestAddingAnExerciseShowsItToEveryMember(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona, petras := logging.jonas, logging.ruta, logging.ona, logging.petras
	press := createExercise(t, client, ruta, "Landmine press", nil)

	added := addExerciseToSession(client, ruta, logging.session, press.ID.String()).AssertOK()
	addedID := added.JSON[struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}]().Data.ID
	sessionPage(client, jonas, logging.session).
		AssertProp("loggedExercises.1.id", addedID).
		AssertProp("loggedExercises.1.exercise.displayName", "Landmine press").
		AssertProp("loggedExercises.1.addedBy", formatUserID(ruta)).
		AssertProp("loggedExercises.1.sets", []any{}).
		AssertProp("loggedExercises.1.hasFormerParticipantData", false)

	// Twice is CONFLICT (the page opens the card it has), and the list
	// stays as it was.
	addExerciseToSession(client, jonas, logging.session, press.ID.String()).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	addExerciseToSession(client, jonas, logging.session, uuid.New().String()).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	addExerciseToSession(client, jonas, logging.session, "squat").AssertStatus(422).AssertJSONPath("error", "VALIDATION")
	addExerciseToSession(client, ona, logging.session, press.ID.String()).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	addExerciseToSession(client, petras, logging.session, press.ID.String()).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	if got := sessionExerciseNames(t, client, ruta, logging.session); !slices.Equal(got, []string{"Belt squat", "Landmine press"}) {
		t.Errorf("the list is %v", got)
	}

	// An invitee's preview has no log, and the page reloads it alone.
	sessionPage(client, ona, logging.session).AssertProp("loggedExercises", []any{})
	sessionPage(client, jonas, logging.session).ReloadOnly("loggedExercises").
		AssertProp("loggedExercises.0.exercise.displayName", "Belt squat").
		AssertPropMissing("session")
}

func TestLoggedSetsComeWithTheirParticipantsAsStrings(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	logSet(t, client, ruta, logging.exercise, jonas, "62.5", 8)
	if _, err := actions.SaveSessionExerciseNote(client.Context(), jonas.ID, logging.exercise.ID, ruta.ID, "Seat 4"); err != nil {
		t.Fatal(err)
	}

	sessionPage(client, jonas, logging.session).
		AssertProp("loggedExercises.0.sets.0.userId", formatUserID(jonas)).
		AssertProp("loggedExercises.0.sets.0.recordedBy", formatUserID(ruta)).
		AssertProp("loggedExercises.0.sets.0.setNumber", float64(1)).
		AssertProp("loggedExercises.0.sets.0.weightKg", "62.50").
		AssertProp("loggedExercises.0.sets.0.reps", float64(8)).
		AssertProp("loggedExercises.0.notes.0.userId", formatUserID(ruta)).
		AssertProp("loggedExercises.0.notes.0.note", "Seat 4").
		AssertProp("loggedExercises.0.notes.0.updatedBy.id", formatUserID(jonas)).
		AssertProp("loggedExercises.0.notes.0.updatedBy.displayName", "Jonas")
}

func TestReorderingPersistsForEveryMember(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona := logging.jonas, logging.ruta, logging.ona
	press := addSessionExercise(t, client, jonas, logging.session, createExercise(t, client, jonas, "Landmine press", nil).ID)
	row := addSessionExercise(t, client, jonas, logging.session, createExercise(t, client, jonas, "Seal row", nil).ID)

	// Rūta drags the row to the top; Jonas sees it after a reload.
	moveSessionExercise(client, ruta, row.ID, 1).AssertOK().AssertJSONPath("ok", true)
	if got := sessionExerciseNames(t, client, jonas, logging.session); !slices.Equal(got, []string{"Seal row", "Belt squat", "Landmine press"}) {
		t.Fatalf("after moving the row up, the list is %v", got)
	}

	// Move down by one, and past the end (last).
	moveSessionExercise(client, jonas, row.ID, 2).AssertOK()
	moveSessionExercise(client, jonas, logging.exercise.ID, 99).AssertOK()
	if got := sessionExerciseNames(t, client, ruta, logging.session); !slices.Equal(got, []string{"Seal row", "Landmine press", "Belt squat"}) {
		t.Fatalf("after moving down, the list is %v", got)
	}
	// A removal leaves a gap; moving renumbers them 1..n.
	removeSessionExercise(client, jonas, press.ID).AssertOK()
	moveSessionExercise(client, jonas, logging.exercise.ID, 1).AssertOK()
	sessionPage(client, ruta, logging.session).
		AssertProp("loggedExercises.0.position", float64(1)).
		AssertProp("loggedExercises.1.position", float64(2)).
		AssertProp("loggedExercises.1.id", row.ID.String())

	moveSessionExercise(client, jonas, row.ID, 0).AssertStatus(422).AssertJSONPath("error", "VALIDATION")
	moveSessionExercise(client, ona, row.ID, 1).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	moveSessionExercise(client, logging.petras, row.ID, 1).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	moveSessionExercise(client, jonas, uuid.New(), 1).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
}

func TestRemovingAnExerciseRemovesItsSetsForEveryone(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	logSet(t, client, ruta, logging.exercise, jonas, "100", 5)
	logSet(t, client, jonas, logging.exercise, ruta, "50", 5)

	removeSessionExercise(client, ruta, logging.exercise.ID).AssertOK().AssertJSONPath("ok", true)
	sessionPage(client, jonas, logging.session).AssertProp("loggedExercises", []any{})
	client.AssertDatabaseEmpty("session_sets")
	removeSessionExercise(client, ruta, logging.exercise.ID).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")

	// What someone who left logged keeps the exercise: the page says so up
	// front, and the endpoint refuses.
	exercise := addSessionExercise(t, client, jonas, logging.session, logging.exercise.ExerciseID)
	logSet(t, client, ruta, exercise, ruta, "50", 5)
	changeParticipation(client, ruta, logging.session, "leave").AssertOK()
	sessionPage(client, jonas, logging.session).
		AssertProp("loggedExercises.0.hasFormerParticipantData", true).
		AssertProp("loggedExercises.0.sets", []any{})
	removeSessionExercise(client, jonas, exercise.ID).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
}

func TestTheExerciseListDoesNotChangeOnceLocked(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	press := createExercise(t, client, jonas, "Landmine press", nil)
	changeStatus(t, client, jonas, logging.session, models.SessionCompleted)

	// Inside the edit window a completed session still changes…
	backdateCompletion(t, client, logging.session, 6)
	addExerciseToSession(client, ruta, logging.session, press.ID.String()).AssertOK()

	// …past it, nothing does.
	backdateCompletion(t, client, logging.session, 8)
	addExerciseToSession(client, ruta, logging.session, press.ID.String()).AssertStatus(423).AssertJSONPath("error", "LOCKED")
	moveSessionExercise(client, ruta, logging.exercise.ID, 2).AssertStatus(423).AssertJSONPath("error", "LOCKED")
	removeSessionExercise(client, ruta, logging.exercise.ID).AssertStatus(423).AssertJSONPath("error", "LOCKED")
	if got := sessionExerciseNames(t, client, jonas, logging.session); !slices.Equal(got, []string{"Belt squat", "Landmine press"}) {
		t.Fatalf("the locked session's list is %v", got)
	}

}

func TestTheExerciseListDoesNotChangeOnceCancelled(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	press := createExercise(t, client, jonas, "Landmine press", nil)
	setSessionStatus(client, jonas, logging.session, models.SessionCancelled).AssertOK()

	addExerciseToSession(client, ruta, logging.session, press.ID.String()).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	moveSessionExercise(client, ruta, logging.exercise.ID, 1).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	removeSessionExercise(client, ruta, logging.exercise.ID).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	// What was logged stays readable.
	sessionPage(client, ruta, logging.session).AssertProp("loggedExercises.0.exercise.displayName", "Belt squat")
}

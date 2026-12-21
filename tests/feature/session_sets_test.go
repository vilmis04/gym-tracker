package feature_test

import (
	"slices"
	"strconv"
	"testing"

	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// The exercise card's set endpoints (E08-T04): POST
// /actions/session-exercises/{id}/sets (log), PATCH and DELETE
// /actions/sets/{id}.

func logSetOverHTTP(client *laraveltest.Client, user models.User, sessionExerciseID uuid.UUID, body map[string]any) *webtest.Response {
	return client.ActingAs(&user).PostJSON(sessionExercisePath(sessionExerciseID, "/sets"), body)
}

func setPath(setID string) string {
	return "/actions/sets/" + setID
}

func updateSetOverHTTP(client *laraveltest.Client, user models.User, setID string, weightKg string, reps int) *webtest.Response {
	return client.ActingAs(&user).PatchJSON(setPath(setID), map[string]any{"weightKg": weightKg, "reps": reps})
}

func deleteSetOverHTTP(client *laraveltest.Client, user models.User, setID string) *webtest.Response {
	return client.ActingAs(&user).DeleteJSON(setPath(setID))
}

// newSet is a set to log for participant, with the client's id when one
// is given.
func newSet(participant models.User, weightKg string, reps int, setID string) map[string]any {
	body := map[string]any{"participantId": formatUserID(participant), "weightKg": weightKg, "reps": reps}
	if setID != "" {
		body["id"] = setID
	}

	return body
}

// answeredSet is a set endpoint's data.
func answeredSet(response *webtest.Response) actions.SessionLogSet {
	return response.AssertOK().JSON[struct {
		Data actions.SessionLogSet `json:"data"`
	}]().Data
}

// pageSets is the reader's session page's sets of its first exercise as
// "participant:number:weight×reps".
func pageSets(t *testing.T, client *laraveltest.Client, reader models.User, session models.GymSession) []string {
	t.Helper()

	entries := sessionPage(client, reader, session).AssertOK().Prop[[]actions.SessionLogEntry]("loggedExercises")
	described := []string{}
	for _, set := range entries[0].Sets {
		described = append(described, set.UserID+":"+strconv.Itoa(set.SetNumber)+":"+set.WeightKg.String()+"×"+strconv.Itoa(set.Reps))
	}

	return described
}

func TestSetsAreLoggedEditedAndDeletedForAnyMember(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	jonasID, rutaID := formatUserID(jonas), formatUserID(ruta)

	first := answeredSet(logSetOverHTTP(client, jonas, logging.exercise.ID, newSet(jonas, "82.5", 8, "")))
	if first.UserID != jonasID || first.SetNumber != 1 || first.WeightKg.String() != "82.50" || first.Reps != 8 || first.RecordedBy == nil || *first.RecordedBy != jonasID {
		t.Fatalf("the logged set is %+v", first)
	}
	// Rūta logs Jonas's second set for him (D2) and her own.
	second := answeredSet(logSetOverHTTP(client, ruta, logging.exercise.ID, newSet(jonas, "80", 6, "")))
	answeredSet(logSetOverHTTP(client, ruta, logging.exercise.ID, newSet(ruta, "40", 10, "")))
	if second.SetNumber != 2 || *second.RecordedBy != rutaID {
		t.Fatalf("Rūta's set for Jonas is %+v", second)
	}

	edited := answeredSet(updateSetOverHTTP(client, jonas, second.ID.String(), "85", 5))
	if edited.WeightKg.String() != "85.00" || edited.Reps != 5 || *edited.RecordedBy != jonasID {
		t.Fatalf("the edited set is %+v", edited)
	}
	deleteSetOverHTTP(client, ruta, first.ID.String()).AssertOK().AssertJSONPath("data", nil)

	// Kept after a reload, renumbered after the delete.
	want := []string{jonasID + ":1:85.00×5", rutaID + ":1:40.00×10"}
	if got := pageSets(t, client, ruta, logging.session); !slices.Equal(got, want) {
		t.Fatalf("the page shows %v, want %v", got, want)
	}

	deleteSetOverHTTP(client, ruta, first.ID.String()).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	updateSetOverHTTP(client, ruta, first.ID.String(), "85", 5).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	updateSetOverHTTP(client, ruta, "set-1", "85", 5).AssertStatus(404)
}

func TestSendingASetAgainSavesItOnce(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	setID := uuid.New().String()

	saved := answeredSet(logSetOverHTTP(client, jonas, logging.exercise.ID, newSet(jonas, "60", 8, setID)))
	if saved.ID.String() != setID {
		t.Fatalf("the set's id is %s, want the client's %s", saved.ID, setID)
	}
	// Retry after an answer that never arrived: the same set, not a second.
	again := answeredSet(logSetOverHTTP(client, jonas, logging.exercise.ID, newSet(jonas, "60", 8, setID)))
	if again.ID != saved.ID || again.SetNumber != 1 {
		t.Fatalf("sending it again answered %+v", again)
	}
	if got := pageSets(t, client, jonas, logging.session); len(got) != 1 {
		t.Fatalf("the page shows %v", got)
	}

	// The id of someone else's set is taken.
	logSetOverHTTP(client, jonas, logging.exercise.ID, newSet(ruta, "60", 8, setID)).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
}

func TestSetInputIsValidated(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas := logging.jonas
	set := logSet(t, client, jonas, logging.exercise, jonas, "60", 8)

	invalid := []map[string]any{
		{"participantId": formatUserID(jonas), "weightKg": "60.125", "reps": 8},
		{"participantId": formatUserID(jonas), "weightKg": "-2.5", "reps": 8},
		{"participantId": formatUserID(jonas), "weightKg": "10000", "reps": 8},
		{"participantId": formatUserID(jonas), "weightKg": "sixty", "reps": 8},
		{"participantId": formatUserID(jonas), "weightKg": "1e2", "reps": 8},
		{"participantId": formatUserID(jonas), "weightKg": "60", "reps": 0},
		{"participantId": formatUserID(jonas), "weightKg": "60", "reps": 1000},
		{"participantId": formatUserID(jonas), "reps": 8},
		{"participantId": "jonas", "weightKg": "60", "reps": 8},
		{"weightKg": "60", "reps": 8},
		{"participantId": formatUserID(jonas), "weightKg": "60", "reps": 8, "id": "set-1"},
	}
	for _, body := range invalid {
		logSetOverHTTP(client, jonas, logging.exercise.ID, body).AssertStatus(422).AssertJSONPath("error", "VALIDATION")
	}
	updateSetOverHTTP(client, jonas, set.ID.String(), "60.001", 8).AssertStatus(422).AssertJSONPath("error", "VALIDATION")

	// The bounds themselves are fine.
	answeredSet(logSetOverHTTP(client, jonas, logging.exercise.ID, newSet(jonas, "0", 1, "")))
	answeredSet(logSetOverHTTP(client, jonas, logging.exercise.ID, newSet(jonas, "9999.99", 999, "")))
}

func TestOnlyMembersLogSetsAndOnlyForMembers(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona, petras := logging.jonas, logging.ruta, logging.ona, logging.petras
	set := logSet(t, client, jonas, logging.exercise, ruta, "40", 10)

	// For an invitee or an outsider: CONFLICT.
	logSetOverHTTP(client, jonas, logging.exercise.ID, newSet(ona, "40", 10, "")).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	logSetOverHTTP(client, jonas, logging.exercise.ID, newSet(petras, "40", 10, "")).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	// By an invitee: FORBIDDEN; by an outsider: NOT_FOUND.
	logSetOverHTTP(client, ona, logging.exercise.ID, newSet(ona, "40", 10, "")).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	updateSetOverHTTP(client, ona, set.ID.String(), "45", 10).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	logSetOverHTTP(client, petras, logging.exercise.ID, newSet(petras, "40", 10, "")).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	deleteSetOverHTTP(client, petras, set.ID.String()).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	logSetOverHTTP(client, jonas, uuid.New(), newSet(jonas, "40", 10, "")).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")

	// A former participant's sets stay as they were.
	removeParticipant(client, jonas, logging.session, ruta).AssertOK()
	updateSetOverHTTP(client, jonas, set.ID.String(), "45", 10).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	deleteSetOverHTTP(client, jonas, set.ID.String()).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
}

func TestSetsDoNotChangeOnceLocked(t *testing.T) {
	client := tests.New(t)
	locked := startLoggingSession(t, client)
	set := logSet(t, client, locked.jonas, locked.exercise, locked.jonas, "60", 8)
	changeStatus(t, client, locked.jonas, locked.session, models.SessionCompleted)
	backdateCompletion(t, client, locked.session, 6)
	answeredSet(updateSetOverHTTP(client, locked.ruta, set.ID.String(), "62.5", 8))

	backdateCompletion(t, client, locked.session, 8)
	logSetOverHTTP(client, locked.ruta, locked.exercise.ID, newSet(locked.ruta, "40", 10, "")).AssertStatus(423).AssertJSONPath("error", "LOCKED")
	updateSetOverHTTP(client, locked.ruta, set.ID.String(), "65", 8).AssertStatus(423).AssertJSONPath("error", "LOCKED")
	deleteSetOverHTTP(client, locked.ruta, set.ID.String()).AssertStatus(423).AssertJSONPath("error", "LOCKED")
}

func TestSetsDoNotChangeOnceCancelled(t *testing.T) {
	client := tests.New(t)
	cancelled := startLoggingSession(t, client)
	cancelledSet := logSet(t, client, cancelled.jonas, cancelled.exercise, cancelled.jonas, "60", 8)
	setSessionStatus(client, cancelled.jonas, cancelled.session, models.SessionCancelled).AssertOK()
	logSetOverHTTP(client, cancelled.ruta, cancelled.exercise.ID, newSet(cancelled.ruta, "40", 10, "")).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	updateSetOverHTTP(client, cancelled.ruta, cancelledSet.ID.String(), "65", 8).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	deleteSetOverHTTP(client, cancelled.ruta, cancelledSet.ID.String()).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
}

// logSetsOverHTTP is POST /actions/session-exercises/{id}/sets/batch.
func logSetsOverHTTP(client *laraveltest.Client, user models.User, sessionExerciseID uuid.UUID, participant models.User, sets []map[string]any) *webtest.Response {
	return client.ActingAs(&user).PostJSON(sessionExercisePath(sessionExerciseID, "/sets/batch"), map[string]any{
		"participantId": formatUserID(participant),
		"sets":          sets,
	})
}

// batchSet is one set of a batch, with a new client id.
func batchSet(weightKg string, reps int) map[string]any {
	return map[string]any{"id": uuid.New().String(), "weightKg": weightKg, "reps": reps}
}

func TestCopyingSetsLogsThemInOrderOnce(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	jonasID := formatUserID(jonas)
	logSet(t, client, jonas, logging.exercise, jonas, "50", 10)

	// Rūta copies Jonas's last attempt for him: after his set, in order.
	copied := []map[string]any{batchSet("60", 8), batchSet("60", 8), batchSet("57.5", 7)}
	answered := logSetsOverHTTP(client, ruta, logging.exercise.ID, jonas, copied).AssertOK().JSON[struct {
		Data []actions.SessionLogSet `json:"data"`
	}]().Data
	if len(answered) != 3 || answered[0].ID.String() != copied[0]["id"] || answered[2].SetNumber != 4 || *answered[2].RecordedBy != formatUserID(ruta) {
		t.Fatalf("the copied sets are %+v", answered)
	}
	want := []string{jonasID + ":1:50.00×10", jonasID + ":2:60.00×8", jonasID + ":3:60.00×8", jonasID + ":4:57.50×7"}
	if got := pageSets(t, client, jonas, logging.session); !slices.Equal(got, want) {
		t.Fatalf("the page shows %v, want %v", got, want)
	}

	// Sending them again (Retry) logs nothing twice.
	logSetsOverHTTP(client, ruta, logging.exercise.ID, jonas, copied).AssertOK()
	// One taken id refuses the whole batch: nothing of it is logged.
	taken := []map[string]any{batchSet("70", 5), {"id": copied[0]["id"], "weightKg": "60", "reps": 8}}
	logSetsOverHTTP(client, jonas, logging.exercise.ID, ruta, taken).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	if got := pageSets(t, client, jonas, logging.session); !slices.Equal(got, want) {
		t.Fatalf("after a resend and a refused batch the page shows %v, want %v", got, want)
	}
	// The copies are sets like any other: editable.
	answeredSet(updateSetOverHTTP(client, jonas, answered[2].ID.String(), "60", 6))

	tooMany := make([]map[string]any, 51)
	for index := range tooMany {
		tooMany[index] = batchSet("60", 8)
	}
	duplicate := batchSet("60", 8)
	invalid := [][]map[string]any{
		{},
		tooMany,
		{duplicate, duplicate},
		{{"id": "set-1", "weightKg": "60", "reps": 8}},
		{{"weightKg": "60", "reps": 8}},
		{batchSet("60.125", 8)},
		{batchSet("60", 0)},
	}
	for _, sets := range invalid {
		logSetsOverHTTP(client, jonas, logging.exercise.ID, jonas, sets).AssertStatus(422).AssertJSONPath("error", "VALIDATION")
	}
	logSetsOverHTTP(client, jonas, logging.exercise.ID, logging.ona, []map[string]any{batchSet("60", 8)}).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	logSetsOverHTTP(client, logging.petras, logging.exercise.ID, logging.petras, []map[string]any{batchSet("60", 8)}).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
}

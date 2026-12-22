package feature_test

import (
	"strings"
	"testing"

	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// The exercise card's note endpoint (E08-T06): PUT
// /actions/session-exercises/{id}/notes/{participant}.

func saveNoteOverHTTP(client *laraveltest.Client, user models.User, sessionExerciseID uuid.UUID, participant string, body map[string]any) *webtest.Response {
	return client.ActingAs(&user).PutJSON(sessionExercisePath(sessionExerciseID, "/notes/"+participant), body)
}

// answeredNote is the note endpoint's data (nil: the note was deleted).
func answeredNote(response *webtest.Response) *actions.SessionLogNote {
	return response.AssertOK().JSON[struct {
		Data *actions.SessionLogNote `json:"data"`
	}]().Data
}

// pageNotes is the reader's session page's notes of its first exercise as
// "participant:note (editor)".
func pageNotes(t *testing.T, client *laraveltest.Client, reader models.User, session models.GymSession) []string {
	t.Helper()

	entries := sessionPage(client, reader, session).AssertOK().Prop[[]actions.SessionLogEntry]("loggedExercises")
	described := []string{}
	for _, note := range entries[0].Notes {
		described = append(described, describeNote(note))
	}

	return described
}

func describeNote(note actions.SessionLogNote) string {
	editor := "nobody"
	if note.UpdatedBy != nil {
		editor = note.UpdatedBy.DisplayName + " " + note.UpdatedBy.ID
	}

	return note.UserID + ":" + note.Note + " (" + editor + ")"
}

func TestAnyMemberSavesAParticipantsNoteAndTheLastSaveWins(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	jonasID, rutaID := formatUserID(jonas), formatUserID(ruta)

	// Rūta writes Jonas's note (D2): trimmed, she is its editor.
	saved := answeredNote(saveNoteOverHTTP(client, ruta, logging.exercise.ID, jonasID, map[string]any{"note": "  Seat 4\nnarrow grip  "}))
	if saved == nil || describeNote(*saved) != jonasID+":Seat 4\nnarrow grip (Rūta "+rutaID+")" {
		t.Fatalf("the saved note is %+v", saved)
	}
	if got := pageNotes(t, client, jonas, logging.session); len(got) != 1 || got[0] != describeNote(*saved) {
		t.Fatalf("the page shows %q", got)
	}

	// Jonas saves after her: his note, his name.
	answeredNote(saveNoteOverHTTP(client, jonas, logging.exercise.ID, jonasID, map[string]any{"note": "Seat 5"}))
	want := jonasID + ":Seat 5 (Jonas " + jonasID + ")"
	if got := pageNotes(t, client, ruta, logging.session); len(got) != 1 || got[0] != want {
		t.Fatalf("after Jonas's save the page shows %q, want %q", got, want)
	}

	// The longest note fits; one character more doesn't, and nothing changes.
	longest := strings.Repeat("ž", 1000)
	if note := answeredNote(saveNoteOverHTTP(client, ruta, logging.exercise.ID, rutaID, map[string]any{"note": longest})); note == nil || note.Note != longest {
		t.Fatalf("the longest note was answered as %+v", note)
	}
	saveNoteOverHTTP(client, ruta, logging.exercise.ID, rutaID, map[string]any{"note": longest + "ž"}).
		AssertStatus(422).AssertJSONPath("error", "VALIDATION")
	saveNoteOverHTTP(client, ruta, logging.exercise.ID, rutaID, map[string]any{}).
		AssertStatus(422).AssertJSONPath("error", "VALIDATION")
	if got := pageNotes(t, client, ruta, logging.session); len(got) != 2 {
		t.Fatalf("the page shows %q", got)
	}

	// A blank note deletes it.
	if note := answeredNote(saveNoteOverHTTP(client, jonas, logging.exercise.ID, rutaID, map[string]any{"note": "  "})); note != nil {
		t.Fatalf("a blank note was answered as %+v", note)
	}
	if got := pageNotes(t, client, ruta, logging.session); len(got) != 1 || got[0] != want {
		t.Fatalf("after deleting Rūta's note the page shows %q", got)
	}
}

func TestNotesAreSavedOnlyByMembersForMembers(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ona, petras := logging.jonas, logging.ona, logging.petras
	jonasID := formatUserID(jonas)
	body := map[string]any{"note": "Seat 4"}

	saveNoteOverHTTP(client, ona, logging.exercise.ID, jonasID, body).AssertStatus(403)
	saveNoteOverHTTP(client, petras, logging.exercise.ID, jonasID, body).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	// For the invitee or an outsider: not a participant.
	saveNoteOverHTTP(client, jonas, logging.exercise.ID, formatUserID(ona), body).AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	saveNoteOverHTTP(client, jonas, logging.exercise.ID, formatUserID(petras), body).AssertStatus(409)
	saveNoteOverHTTP(client, jonas, uuid.New(), jonasID, body).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	saveNoteOverHTTP(client, jonas, logging.exercise.ID, "0", body).AssertStatus(404)

	if got := pageNotes(t, client, jonas, logging.session); len(got) != 0 {
		t.Fatalf("the page shows %q", got)
	}
}

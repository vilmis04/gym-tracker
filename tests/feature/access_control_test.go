package feature_test

import (
	"encoding/json/v2"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// Who may do what over HTTP, for every endpoint (E10-T04). Each feature's
// own tests cover what its endpoints allow; these go through the route list,
// so a new endpoint without a sign-in check, or with an id nobody tried from
// another account, fails here. docs/security-review.md maps every table and
// operation to its tests.

type listedRoute struct {
	Methods []string `json:"methods"`
	URI     string   `json:"uri"`
}

// listEndpoints lists the app's routes as "DELETE /actions/sets/{set}".
func listEndpoints(t *testing.T, client *laraveltest.Client) []string {
	t.Helper()

	output := client.Command("route:list --json").AssertSuccessful().Stdout
	var routes []listedRoute
	if err := json.Unmarshal([]byte(output), &routes); err != nil {
		t.Fatal(err)
	}
	var endpoints []string
	for _, route := range routes {
		for _, method := range route.Methods {
			if method != http.MethodHead {
				endpoints = append(endpoints, method+" "+route.URI)
			}
		}
	}

	return endpoints
}

func requestEndpoint(t *testing.T, client *laraveltest.Client, method, path string, body any) *webtest.Response {
	t.Helper()

	switch method {
	case http.MethodGet:
		return client.GetJSON(path)
	case http.MethodPost:
		return client.PostJSON(path, body)
	case http.MethodPut:
		return client.PutJSON(path, body)
	case http.MethodPatch:
		return client.PatchJSON(path, body)
	case http.MethodDelete:
		return client.DeleteJSON(path)
	default:
		t.Fatalf("no request for %s", method)

		return nil
	}
}

// publicEndpoints are the routes a guest may open; all others need sign-in.
var publicEndpoints = []string{
	"GET /", "GET /sign-in", "GET /dashboard", // Redirects to the visitor's language.
	"GET /up", "GET /api/health", "GET /api/health/queue",
	"GET /auth/google/redirect", "GET /auth/google/callback",
	"GET /lt", "GET /lt/sign-in", "GET /en", "GET /en/sign-in",
	"GET /lt/privacy", "GET /en/privacy",
	// 404 unless turned on (TestDeveloperPagesAreHiddenInProduction).
	"GET /dev/tokens", "GET /dev/ui", "GET /dev/format", "GET /dev/og-image/{locale}", "GET /dev/sign-in", "GET /debug/error",
	// The framework's disks: public files, and private ones with a signed URL.
	"GET /storage/{path...}", "PUT /storage/{path...}",
	"GET /storage/private/local/{path...}", "PUT /storage/private/local/{path...}",
	// Unknown paths.
	"GET /lt/{fallback...}", "GET /en/{fallback...}", "GET /{fallback...}", "GET /api/{fallback...}",
	// Answers 403 instead (TestOnlyAcceptedMembersSubscribeToASessionsChanges).
	"POST /broadcasting/auth",
}

func TestEveryEndpointThatIsNotPublicNeedsASignedInUser(t *testing.T) {
	client := tests.New(t)
	placeholders := strings.NewReplacer(
		"{user}", "1", "{participant}", "1", "{code}", "a-code",
		"{connection}", uuid.New().String(), "{exercise}", uuid.New().String(), "{machine}", uuid.New().String(),
		"{session}", uuid.New().String(), "{sessionExercise}", uuid.New().String(), "{set}", uuid.New().String(),
	)

	checked := 0
	for _, endpoint := range listEndpoints(t, client) {
		if slices.Contains(publicEndpoints, endpoint) {
			continue
		}
		method, uri, _ := strings.Cut(endpoint, " ")
		response := requestEndpoint(t, client, method, placeholders.Replace(uri), map[string]any{})
		if response.Status != http.StatusUnauthorized {
			t.Errorf("a guest's %s answered %d, want 401", endpoint, response.Status)
		}
		checked++
	}
	if checked == 0 {
		t.Error("no endpoint was checked")
	}
}

// appTables are the tables with what people enter, which a refused request
// must leave as they were.
var appTables = []string{
	"users", "buddy_connections", "machines", "machine_translations", "exercises", "exercise_translations", "exercise_tags", "tags",
	"gym_sessions", "session_participants", "session_exercises", "session_sets", "session_exercise_notes",
}

func readTables(t *testing.T, client *laraveltest.Client) map[string]string {
	t.Helper()

	contents := make(map[string]string, len(appTables))
	for _, table := range appTables {
		rows, err := db.Select[string](client.Context(), "select coalesce(string_agg(row_text, chr(10) order by row_text), '') from (select "+table+"::text as row_text from "+table+") as written")
		if err != nil {
			t.Fatal(err)
		}
		contents[table] = rows[0]
	}

	return contents
}

// accessAttempt is a request with the ids of other people's records.
type accessAttempt struct {
	endpoint string
	path     string
	body     map[string]any
	// isOpenToInvitees marks what someone invited to the session may do.
	isOpenToInvitees bool
	// isSilent marks an endpoint that answers OK having changed nothing.
	isSilent bool
}

func TestNobodyReachesOtherPeoplesRecordsByTheirIDs(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona, petras := logging.jonas, logging.ruta, logging.ona, logging.petras
	set := logSet(t, client, jonas, logging.exercise, ruta, "62.5", 8)
	if _, err := actions.SaveSessionExerciseNote(client.Context(), jonas.ID, logging.exercise.ID, ruta.ID, "Sore knee"); err != nil {
		t.Fatal(err)
	}
	machine := createMachine(t, client, jonas, "Belt squat machine")
	pressID := createExercise(t, client, jonas, "Landmine press", nil).ID
	connectionID := client.ActingAs(&ruta).Get("/en/buddies").Prop[string]("buddies.0.connectionId")
	// Someone who was in the session and left is an outsider to it again.
	former := createUser(client, "Kazys")
	makeBuddies(t, client, jonas, former)
	joinSession(t, client, logging.session, former)
	changeParticipation(client, former, logging.session, "leave").AssertOK()

	sessionPath := "/actions/sessions/" + logging.session.ID.String()
	exercisePath := "/actions/session-exercises/" + logging.exercise.ID.String()
	setPath := "/actions/sets/" + set.ID.String()
	attempts := []accessAttempt{
		{endpoint: "GET /en/sessions/{session}", path: "/en/sessions/" + logging.session.ID.String(), isOpenToInvitees: true},
		{endpoint: "GET /en/progress/session/{session}", path: "/en/progress/session/" + logging.session.ID.String()},
		{endpoint: "PATCH /actions/sessions/{session}", path: sessionPath, body: map[string]any{"title": "Mine now"}},
		{endpoint: "POST /actions/sessions/{session}/status", path: sessionPath + "/status", body: map[string]any{"status": "completed"}},
		{endpoint: "POST /actions/sessions/{session}/participants", path: sessionPath + "/participants", body: map[string]any{"buddyIds": []string{formatUserID(petras)}}},
		{endpoint: "DELETE /actions/sessions/{session}/participants/{user}", path: sessionPath + "/participants/" + formatUserID(ruta)},
		{endpoint: "POST /actions/sessions/{session}/accept", path: sessionPath + "/accept", isOpenToInvitees: true},
		{endpoint: "POST /actions/sessions/{session}/decline", path: sessionPath + "/decline", isOpenToInvitees: true},
		{endpoint: "POST /actions/sessions/{session}/leave", path: sessionPath + "/leave"},
		{endpoint: "POST /actions/sessions/{session}/exercises", path: sessionPath + "/exercises", body: map[string]any{"exerciseId": pressID.String()}},
		{endpoint: "GET /actions/sessions/{session}/last-attempts", path: sessionPath + "/last-attempts"},
		{endpoint: "DELETE /actions/session-exercises/{sessionExercise}", path: exercisePath},
		{endpoint: "POST /actions/session-exercises/{sessionExercise}/position", path: exercisePath + "/position", body: map[string]any{"position": 1}},
		{endpoint: "POST /actions/session-exercises/{sessionExercise}/sets", path: exercisePath + "/sets", body: newSet(ruta, "100", 5, "")},
		{endpoint: "POST /actions/session-exercises/{sessionExercise}/sets/batch", path: exercisePath + "/sets/batch", body: map[string]any{"participantId": formatUserID(ruta), "sets": []map[string]any{batchSet("40", 8)}}},
		{endpoint: "PUT /actions/session-exercises/{sessionExercise}/notes/{participant}", path: exercisePath + "/notes/" + formatUserID(ruta), body: map[string]any{"note": "Not yours"}},
		{endpoint: "PATCH /actions/sets/{set}", path: setPath, body: map[string]any{"weightKg": "1.00", "reps": 1}},
		{endpoint: "DELETE /actions/sets/{set}", path: setPath},
		{endpoint: "PATCH /actions/exercises/{exercise}", path: "/actions/exercises/" + pressID.String(), body: map[string]any{"name": "Mine now"}},
		{endpoint: "DELETE /actions/exercises/{exercise}", path: "/actions/exercises/" + pressID.String()},
		{endpoint: "PATCH /actions/machines/{machine}", path: "/actions/machines/" + machine.ID.String(), body: map[string]any{"name": "Mine now"}},
		{endpoint: "DELETE /actions/buddies/{connection}", path: "/actions/buddies/" + connectionID, isSilent: true},
		{endpoint: "DELETE /actions/buddies/requests/{user}", path: requestPath(ruta)},
		{endpoint: "POST /actions/buddies/requests/{user}/accept", path: requestPath(ruta) + "/accept"},
		{endpoint: "POST /actions/buddies/requests/{user}/decline", path: requestPath(ruta) + "/decline"},
	}

	// Every endpoint with an id is tried, but those open to anyone signed in.
	openEndpoints := []string{
		"POST /actions/buddies/requests/{user}", "GET /actions/exercises/{exercise}",
		"GET /en/exercises/{exercise}", "GET /en/progress/exercise/{exercise}", "GET /en/buddies/add/{code}",
	}
	for _, endpoint := range listEndpoints(t, client) {
		isTried := slices.Contains(openEndpoints, endpoint) ||
			slices.ContainsFunc(attempts, func(attempt accessAttempt) bool { return attempt.endpoint == endpoint })
		_, uri, _ := strings.Cut(endpoint, " ")
		if strings.Contains(uri, "{") && !isTried && (strings.HasPrefix(uri, "/actions/") || strings.HasPrefix(uri, "/en/") && uri != "/en/{fallback...}") {
			t.Errorf("%s takes an id: try it here with someone else's", endpoint)
		}
	}

	before := readTables(t, client)
	for _, outsider := range []models.User{petras, former, ona} {
		isInvitee := outsider.ID == ona.ID
		for _, attempt := range attempts {
			if isInvitee && attempt.isOpenToInvitees {
				continue
			}
			t.Run(fmt.Sprintf("%s: %s", outsider.Name, attempt.endpoint), func(t *testing.T) {
				method, _, _ := strings.Cut(attempt.endpoint, " ")
				response := requestEndpoint(t, client.ActingAs(&outsider), method, attempt.path, attempt.body)
				switch {
				case attempt.isSilent:
					response.AssertExactJSON(map[string]any{"ok": true, "data": nil})
				case response.Status != http.StatusForbidden && response.Status != http.StatusNotFound:
					t.Errorf("answered %d, want 403 or 404", response.Status)
				}
				response.AssertDontSee("Sore knee").AssertDontSee("62.5")
				for table, contents := range readTables(t, client) {
					if contents != before[table] {
						t.Errorf("%s changed from\n%s\nto\n%s", table, before[table], contents)
					}
				}
			})
		}
	}
}

package feature_test

import (
	"encoding/json"
	"net/url"
	"slices"
	"strconv"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// libraryPage is the exercises prop: one page of a simple paginator.
type libraryPage struct {
	Data        []exerciseRow `json:"data"`
	CurrentPage int           `json:"current_page"`
	NextPageURL *string       `json:"next_page_url"`
}

func libraryExercises(t *testing.T, client *laraveltest.Client, user models.User, locale string, query url.Values) libraryPage {
	t.Helper()

	return client.ActingAs(&user).Get("/" + locale + "/exercises?" + query.Encode()).
		AssertOK().
		AssertInertia("ExerciseLibrary").
		Prop[libraryPage]("exercises")
}

func tagSlugs(row exerciseRow) []string {
	slugs := make([]string, 0, len(row.Tags))
	for _, tag := range row.Tags {
		slugs = append(slugs, tag.Slug)
	}

	return slugs
}

func TestTheLibraryShowsOnlyExercisesWithEveryChosenTag(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	page := libraryExercises(t, client, ruta, "en", url.Values{"tags": {"legs,barbell"}})

	if got, want := displayNames(page.Data), []string{"Front squat", "Hip thrust", "Romanian deadlift", "Squat"}; !slices.Equal(got, want) {
		t.Fatalf("legs + barbell listed %q, want %q", got, want)
	}
	for _, row := range page.Data {
		if !slices.Contains(tagSlugs(row), "legs") || !slices.Contains(tagSlugs(row), "barbell") {
			t.Errorf("%s has tags %q", row.DisplayName, tagSlugs(row))
		}
	}
	// One tag alone lists more.
	if legs := libraryExercises(t, client, ruta, "en", url.Values{"tags": {"legs"}}); len(legs.Data) <= len(page.Data) {
		t.Errorf("legs alone listed %d exercises", len(legs.Data))
	}
}

func TestTheLibraryListsAlphabeticallyInPagesOf30(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	total, err := db.SelectOne[int](client.Context(), "select count(*) from exercises")
	if err != nil {
		t.Fatal(err)
	}

	var names []string
	for number := 1; ; number++ {
		page := libraryExercises(t, client, ruta, "lt", url.Values{"page": {strconv.Itoa(number)}})
		if page.CurrentPage != number || len(page.Data) > actions.ExerciseLibraryPageSize {
			t.Fatalf("page %d: current_page %d with %d rows", number, page.CurrentPage, len(page.Data))
		}
		names = append(names, displayNames(page.Data)...)
		if page.NextPageURL == nil {
			break
		}
		if len(page.Data) != actions.ExerciseLibraryPageSize {
			t.Fatalf("page %d has %d rows but another page follows", number, len(page.Data))
		}
	}

	if len(names) != total {
		t.Fatalf("the pages listed %d exercises, the catalog has %d", len(names), total)
	}
	// Lithuanian names, alphabetically ignoring case and accents, as the
	// database compares them.
	if sorted := sortNormalized(t, client, names); !slices.Equal(names, sorted) || !slices.Contains(names, "Spaudimas gulint") {
		t.Fatalf("not alphabetical in Lithuanian:\n%q\nwant\n%q", names, sorted)
	}
}

func sortNormalized(t *testing.T, client *laraveltest.Client, names []string) []string {
	t.Helper()

	encoded, err := json.Marshal(names)
	if err != nil {
		t.Fatal(err)
	}
	sorted, err := db.SelectOne[db.JSON[[]string]](client.Context(), `
		select json_agg(value order by lower(f_unaccent(btrim(value))), ordinality)
		from jsonb_array_elements_text(?::jsonb) with ordinality`, string(encoded))
	if err != nil {
		t.Fatal(err)
	}

	return sorted.V
}

func TestTheLibrarySearchesWithinTheMachine(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	barbell, err := db.SelectOne[string](client.Context(), "select id::text from machines where name = 'Barbell'")
	if err != nil {
		t.Fatal(err)
	}

	everywhere := libraryExercises(t, client, ruta, "en", url.Values{"q": {"squat"}})
	onBarbell := libraryExercises(t, client, ruta, "en", url.Values{"q": {"squat"}, "machine": {barbell}})

	assertFinds(t, everywhere.Data, "Squat")
	if len(onBarbell.Data) == 0 || len(onBarbell.Data) >= len(everywhere.Data) {
		t.Fatalf("squat on the barbell listed %q of %q", displayNames(onBarbell.Data), displayNames(everywhere.Data))
	}
	for _, row := range onBarbell.Data {
		if row.MachineID == nil || *row.MachineID != barbell {
			t.Errorf("%s is on %v", row.DisplayName, row.MachineName)
		}
	}
	// Search ranks: the exact name first; another language's name finds it.
	if onBarbell.Data[0].DisplayName != "Squat" {
		t.Errorf("first result %q, want Squat", onBarbell.Data[0].DisplayName)
	}
	assertFinds(t, libraryExercises(t, client, ruta, "en", url.Values{"q": {"spaudimas gul"}}).Data, "Bench press")
}

func TestTheLibraryKeepsOnlyExercisesTheUserHasDone(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	recordExerciseUse(t, client, ruta, seededExerciseID(t, client, "Squat", "Barbell"), time.Now())
	recordExerciseUse(t, client, ruta, seededExerciseID(t, client, "Bench press", "Barbell"), time.Now())

	done := libraryExercises(t, client, ruta, "en", url.Values{"done": {"1"}})
	if got, want := displayNames(done.Data), []string{"Bench press", "Squat"}; !slices.Equal(got, want) {
		t.Fatalf("Rūta has done %q, want %q", got, want)
	}
	if got := libraryExercises(t, client, ruta, "en", url.Values{"done": {"1"}, "tags": {"legs"}}).Data; len(got) != 1 {
		t.Errorf("done legs exercises: %q", displayNames(got))
	}
	if got := libraryExercises(t, client, jonas, "en", url.Values{"done": {"1"}}).Data; len(got) != 0 {
		t.Errorf("Jonas has done nothing, listed %q", displayNames(got))
	}
}

func TestTheLibraryAnswersTheFiltersItApplied(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	query := url.Values{"q": {"  squat "}, "tags": {"legs,nonsense,legs,barbell"}, "machine": {"not-a-uuid"}, "done": {"1"}}

	client.ActingAs(&ruta).Get("/lt/exercises?"+query.Encode()).
		AssertOK().
		AssertInertia("ExerciseLibrary").
		AssertTitle("Pratimai · Gym Tracker").
		AssertProp("filters", map[string]any{"q": "squat", "tags": []string{"legs", "barbell"}, "machineId": nil, "isOnlyDone": true}).
		AssertInertiaMatches(func(props *webtest.JSON) {
			props.First("tags", func(tag *webtest.JSON) { tag.Has("slug").Has("label").Has("category") }).
				First("machines", func(machine *webtest.JSON) { machine.Has("id").Has("name").Has("displayName") }).
				Etc()
		})

	client.NewBrowser().Get("/en/exercises").AssertRedirect("/sign-in")
}

func TestTheExercisePageShowsTheExerciseAndTheLastAttempt(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	squat := seededExerciseID(t, client, "Squat", "Barbell")
	path := "/en/exercises/" + squat.String()

	client.ActingAs(&ruta).Get(path).
		AssertOK().
		AssertInertia("ExerciseDetail").
		AssertTitle("Squat · Gym Tracker").
		AssertProp("exercise.displayName", "Squat").
		AssertProp("exercise.machineName", "Barbell").
		AssertProp("exercise.creatorName", nil).
		AssertProp("exercise.isOwn", false).
		AssertProp("ownMachine", nil).
		AssertProp("isUsed", false).
		AssertProp("lastAttempt", nil)

	lastTime := time.Date(2026, 12, 10, 18, 30, 0, 0, time.UTC)
	recordExerciseUse(t, client, ruta, squat, lastTime.Add(-7*24*time.Hour))
	recordExerciseUse(t, client, ruta, squat, lastTime)

	// The last attempt is the latest session's sets (D6, E08-T03).
	client.ActingAs(&ruta).Get(path).
		AssertProp("isUsed", true).
		AssertProp("lastAttempt.sessionDate", lastTime).
		AssertProp("lastAttempt.sets", []any{map[string]any{"setNumber": float64(1), "weightKg": "20.00", "reps": float64(10)}}).
		AssertProp("lastAttempt.note", nil)
	// Someone else's use blocks deleting, but isn't their attempt.
	client.ActingAs(&jonas).Get(path).AssertProp("isUsed", true).AssertProp("lastAttempt", nil)

	client.ActingAs(&ruta).Get("/lt/exercises/"+squat.String()).AssertProp("exercise.displayName", "Pritūpimai su štanga")
	client.ActingAs(&ruta).Get("/en/exercises/" + uuid.New().String()).AssertNotFound()
}

func TestTheExercisePageOffersRenamingOnlyTheUsersOwnMachine(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	machine := createMachine(t, client, ruta, "Belt squat machine")
	exercise := createExercise(t, client, ruta, "Belt squat", &machine)
	path := "/en/exercises/" + exercise.ID.String()

	client.ActingAs(&ruta).Get(path).
		AssertProp("exercise.isOwn", true).
		AssertProp("exercise.creatorName", "Rūta").
		AssertProp("ownMachine", map[string]any{"id": machine.ID, "name": "Belt squat machine", "displayName": "Belt squat machine"})
	client.ActingAs(&jonas).Get(path).AssertProp("exercise.isOwn", false).AssertProp("ownMachine", nil)
}

func TestOnlyTheCreatorDeletesAnUnusedExercise(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	exercise := createExercise(t, client, ruta, "Belt squat", nil)
	path := "/actions/exercises/" + exercise.ID.String()

	client.ActingAs(&jonas).DeleteJSON(path).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	client.ActingAs(&ruta).DeleteJSON("/actions/exercises/"+seededExerciseID(t, client, "Squat", "Barbell").String()).
		AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	client.AssertDatabaseHas("exercises", db.Values{"id": exercise.ID})

	client.ActingAs(&ruta).DeleteJSON(path).AssertOK().AssertJSONPath("ok", true)
	client.AssertDatabaseMissing("exercises", db.Values{"id": exercise.ID})
	client.ActingAs(&ruta).DeleteJSON(path).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
}

func TestDeletingAnExerciseASessionUsesConflicts(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	exercise := createExercise(t, client, ruta, "Belt squat", nil)
	// Up front the page disables Delete (isUsed); a delete sent anyway is
	// refused by the restrict reference.
	addSessionExercise(t, client, ruta, createSession(t, client, ruta, models.SessionActive), exercise.ID)
	client.ActingAs(&ruta).Get("/en/exercises/"+exercise.ID.String()).AssertProp("isUsed", true).AssertProp("lastAttempt", nil)

	client.ActingAs(&ruta).DeleteJSON("/actions/exercises/"+exercise.ID.String()).
		AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	client.AssertDatabaseHas("exercises", db.Values{"id": exercise.ID})
}

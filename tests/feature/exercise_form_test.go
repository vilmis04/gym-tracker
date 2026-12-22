package feature_test

import (
	"net/url"
	"strings"
	"testing"

	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"
	"uuid"

	"app/models"
	"app/tests"
)

type exerciseSummaryResult struct {
	OK   bool        `json:"ok"`
	Data exerciseRow `json:"data"`
}

type exerciseViewTag struct {
	Slug   string `json:"slug"`
	Label  string `json:"label"`
	Source string `json:"source"`
}

type exerciseViewResult struct {
	OK   bool `json:"ok"`
	Data struct {
		ID                 uuid.UUID         `json:"id"`
		Name               string            `json:"name"`
		DisplayName        string            `json:"displayName"`
		Description        *string           `json:"description"`
		IsSeeded           bool              `json:"isSeeded"`
		DisplayDescription *string           `json:"displayDescription"`
		MachineID          *string           `json:"machineId"`
		MachineName        *string           `json:"machineName"`
		Tags               []exerciseViewTag `json:"tags"`
		IsOwn              bool              `json:"isOwn"`
		CreatorName        *string           `json:"creatorName"`
	} `json:"data"`
}

type tagOptionsResult struct {
	OK   bool `json:"ok"`
	Data []struct {
		Slug     string `json:"slug"`
		Label    string `json:"label"`
		Category string `json:"category"`
	} `json:"data"`
}

func exercisePath(exerciseID uuid.UUID, locale string) string {
	return "/actions/exercises/" + exerciseID.String() + "?" + url.Values{"locale": {locale}}.Encode()
}

func storeExercise(client *laraveltest.Client, user models.User, body map[string]any) *webtest.Response {
	return client.ActingAs(&user).PostJSON("/actions/exercises?locale=en", body)
}

func viewExercise(t *testing.T, client *laraveltest.Client, user models.User, exerciseID uuid.UUID, locale string) exerciseViewResult {
	t.Helper()

	return client.ActingAs(&user).GetJSON(exercisePath(exerciseID, locale)).AssertOK().JSON[exerciseViewResult]()
}

func countUserExercises(t *testing.T, client *laraveltest.Client) int64 {
	t.Helper()

	return countRows(t, client, "select count(*) from exercises where created_by is not null")
}

func TestCreatingAnExerciseFromTheFormAnswersItAsThePickerShowsIt(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	dumbbells := seededMachine(t, client, "Dumbbells")

	created := storeExercise(client, ruta, map[string]any{
		"name":        "  Incline   hammer press ",
		"description": "  Palms facing each other. ",
		"machineId":   dumbbells.ID.String(),
		"tags": []map[string]string{
			{"slug": "chest", "source": "auto"},
			{"slug": "push", "source": "auto"},
			{"slug": "triceps", "source": "manual"},
		},
	}).AssertOK().JSON[exerciseSummaryResult]().Data

	if created.Name != "Incline hammer press" || created.DisplayName != "Incline hammer press" {
		t.Errorf("name %q / %q, want it trimmed with single spaces", created.Name, created.DisplayName)
	}
	if created.MachineID == nil || *created.MachineID != dumbbells.ID.String() || created.MachineName == nil || *created.MachineName != "Dumbbells" {
		t.Errorf("machine %v %v, want Dumbbells", created.MachineID, created.MachineName)
	}
	if len(created.Tags) != 3 {
		t.Errorf("tags %v, want chest, push, triceps", created.Tags)
	}

	// The picker finds it at once, in Lithuanian with the machine's LT name.
	found := assertFinds(t, searchExercises(t, client, ruta, "lt", "incline hammer"), "Incline hammer press")
	if found.ID != created.ID || found.MachineName == nil || *found.MachineName != "Hanteliai" {
		t.Errorf("search found %+v, want the new exercise on Hanteliai", found)
	}

	view := viewExercise(t, client, ruta, created.ID, "en").Data
	if view.Description == nil || *view.Description != "Palms facing each other." {
		t.Errorf("description %v, want it trimmed", view.Description)
	}
	sources := map[string]string{}
	for _, tag := range view.Tags {
		sources[tag.Slug] = tag.Source
	}
	if sources["chest"] != "auto" || sources["push"] != "auto" || sources["triceps"] != "manual" {
		t.Errorf("tag sources %v", sources)
	}
}

func TestTheExerciseFormRejectsInvalidInputAndSavesNothing(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	tooManyTags := make([]map[string]string, 0, 13)
	for _, slug := range []string{"chest", "back", "lats", "traps", "lower_back", "shoulders", "rear_delts", "biceps", "triceps", "forearms", "core", "abs", "obliques"} {
		tooManyTags = append(tooManyTags, map[string]string{"slug": slug, "source": "manual"})
	}

	bodies := map[string]map[string]any{
		"no name":            {},
		"empty name":         {"name": "   "},
		"1-character name":   {"name": " a "},
		"81-character name":  {"name": strings.Repeat("a", 81)},
		"501-character text": {"name": "Sled push", "description": strings.Repeat("ė", 501)},
		"not a machine id":   {"name": "Sled push", "machineId": "sled"},
		"unknown machine":    {"name": "Sled push", "machineId": uuid.New().String()},
		"unknown tag":        {"name": "Sled push", "tags": []map[string]string{{"slug": "sled", "source": "manual"}}},
		"invalid tag source": {"name": "Sled push", "tags": []map[string]string{{"slug": "legs", "source": "robot"}}},
		"tag without slug":   {"name": "Sled push", "tags": []map[string]string{{"source": "auto"}}},
		"13 tags":            {"name": "Sled push", "tags": tooManyTags},
	}
	for name, body := range bodies {
		t.Run(name, func(t *testing.T) {
			storeExercise(client, ruta, body).AssertStatus(422).AssertJSONPath("error", "VALIDATION")
		})
	}

	if count := countUserExercises(t, client); count != 0 {
		t.Fatalf("%d exercises saved, want none", count)
	}

	// The limits themselves pass: 2 and 80 characters (ė counts once), 500 of
	// description, 12 tags.
	storeExercise(client, ruta, map[string]any{"name": "Ėė"}).AssertOK()
	storeExercise(client, ruta, map[string]any{
		"name":        strings.Repeat("ė", 80),
		"description": strings.Repeat("ė", 500),
		"tags":        tooManyTags[:12],
	}).AssertOK()
}

func TestCreatingAnExerciseThatExistsOnTheMachineConflicts(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	barbell := seededMachine(t, client, "Barbell")
	dumbbells := seededMachine(t, client, "Dumbbells")

	for _, name := range []string{"bench PRESS", "  Bénch   press ", "Spaudimas gulint", "spaudimas GULINT"} {
		storeExercise(client, ruta, map[string]any{"name": name, "machineId": barbell.ID.String()}).
			AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	}
	if count := countUserExercises(t, client); count != 0 {
		t.Fatalf("%d exercises saved, want none", count)
	}

	// The same name on another machine, or on none, is another exercise.
	storeExercise(client, ruta, map[string]any{"name": "Bench press", "machineId": dumbbells.ID.String()}).AssertOK()
	storeExercise(client, ruta, map[string]any{"name": "Bench press"}).AssertOK()
	storeExercise(client, ruta, map[string]any{"name": "bench press"}).AssertStatus(409)
}

func TestOnlyTheCreatorEditsAnExercise(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	jonas := createUser(client, "Jonas")
	barbell := seededMachine(t, client, "Barbell")
	exercise := createExercise(t, client, ruta, "Sled push", nil)
	seededID := seededExerciseID(t, client, "Bench press", "Barbell")
	edit := map[string]any{"name": "Sled drag", "tags": []map[string]string{{"slug": "legs", "source": "manual"}}}

	client.ActingAs(&jonas).PatchJSON(exercisePath(exercise.ID, "en"), edit).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	client.ActingAs(&ruta).PatchJSON(exercisePath(seededID, "en"), edit).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	client.ActingAs(&ruta).PatchJSON(exercisePath(uuid.New(), "en"), edit).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	client.ActingAs(&ruta).PatchJSON(exercisePath(exercise.ID, "en"), map[string]any{"name": "Bench press", "machineId": barbell.ID.String()}).
		AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	client.ActingAs(&ruta).PatchJSON(exercisePath(exercise.ID, "en"), map[string]any{"name": "x"}).
		AssertStatus(422).AssertJSONPath("error", "VALIDATION")

	if got := viewExercise(t, client, ruta, exercise.ID, "en").Data; got.Name != "Sled push" || len(got.Tags) != 0 {
		t.Fatalf("after refused edits got %q with %v, want it unchanged", got.Name, got.Tags)
	}

	edited := client.ActingAs(&ruta).PatchJSON(exercisePath(exercise.ID, "lt"), map[string]any{
		"name": "Sled drag", "machineId": barbell.ID.String(), "description": "Backwards.",
		"tags": []map[string]string{{"slug": "legs", "source": "manual"}},
	}).AssertOK().JSON[exerciseSummaryResult]().Data
	if edited.DisplayName != "Sled drag" || edited.MachineName == nil || *edited.MachineName != "Štanga" || len(edited.Tags) != 1 || edited.Tags[0].Label != "Kojos" {
		t.Fatalf("edited %+v, want Sled drag on Štanga with Kojos", edited)
	}

	// An edit sends every field: without tags and description they go.
	client.ActingAs(&ruta).PatchJSON(exercisePath(exercise.ID, "en"), map[string]any{"name": "SLED DRAG"}).AssertOK()
	got := viewExercise(t, client, ruta, exercise.ID, "en").Data
	if got.Name != "SLED DRAG" || got.Description != nil || got.MachineID != nil || len(got.Tags) != 0 {
		t.Fatalf("got %+v, want only the renamed exercise", got)
	}
}

func TestEveryoneReadsAnExerciseButOnlyTheCreatorOwnsIt(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	jonas := createUser(client, "Jonas")
	exercise := createExercise(t, client, ruta, "Sled push", nil)
	seededID := seededExerciseID(t, client, "Bench press", "Barbell")

	asCreator := viewExercise(t, client, ruta, exercise.ID, "en").Data
	if !asCreator.IsOwn || asCreator.CreatorName == nil || *asCreator.CreatorName != "Rūta" {
		t.Errorf("as the creator: isOwn %v, creator %v; want true, Rūta", asCreator.IsOwn, asCreator.CreatorName)
	}
	asOther := viewExercise(t, client, jonas, exercise.ID, "en").Data
	if asOther.IsOwn || asOther.Name != "Sled push" {
		t.Errorf("as another user: isOwn %v, name %q; want false, Sled push", asOther.IsOwn, asOther.Name)
	}

	seeded := viewExercise(t, client, ruta, seededID, "lt").Data
	if seeded.IsOwn || seeded.CreatorName != nil {
		t.Errorf("seeded: isOwn %v, creator %v; want false, none (Gym Tracker)", seeded.IsOwn, seeded.CreatorName)
	}
	if seeded.Name != "Bench press" || seeded.DisplayName != "Spaudimas gulint" || seeded.DisplayDescription == nil || !strings.HasPrefix(*seeded.DisplayDescription, "Gulėdami") {
		t.Errorf("seeded in LT: %q / %q / %v", seeded.Name, seeded.DisplayName, seeded.DisplayDescription)
	}
	if len(seeded.Tags) == 0 || seeded.Tags[0].Source != "manual" {
		t.Errorf("seeded tags %v, want them manual", seeded.Tags)
	}

	client.ActingAs(&ruta).GetJSON(exercisePath(uuid.New(), "en")).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
}

func TestTheFormListsEveryTagInTheReadersLanguage(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	english := client.ActingAs(&ruta).GetJSON("/actions/tags?locale=en").AssertOK().JSON[tagOptionsResult]().Data
	lithuanian := client.ActingAs(&ruta).GetJSON("/actions/tags?locale=lt").AssertOK().JSON[tagOptionsResult]().Data

	if want := countRows(t, client, "select count(*) from tags"); int64(len(english)) != want || int64(len(lithuanian)) != want {
		t.Fatalf("got %d EN and %d LT tags, want %d", len(english), len(lithuanian), want)
	}
	labels := map[string]string{}
	for _, tag := range lithuanian {
		labels[tag.Slug] = tag.Label
	}
	if labels["chest"] != "Krūtinė" || labels["back"] != "Nugara" {
		t.Errorf("LT labels %v", labels)
	}
	if english[0].Category != "equipment" {
		t.Errorf("first category %q, want tags grouped by category", english[0].Category)
	}
}

func TestExerciseFormEndpointsNeedASignedInUser(t *testing.T) {
	client := tests.New(t)

	client.PostJSON("/actions/exercises", map[string]any{"name": "Sled push"}).AssertStatus(401)
	client.PatchJSON(exercisePath(uuid.New(), "en"), map[string]any{"name": "Sled push"}).AssertStatus(401)
	client.GetJSON(exercisePath(uuid.New(), "en")).AssertStatus(401)
	client.GetJSON("/actions/tags").AssertStatus(401)
}

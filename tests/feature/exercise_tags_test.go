package feature_test

import (
	"maps"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

func autoTag(slug string) actions.ExerciseTagChoice {
	return actions.ExerciseTagChoice{Slug: slug, Source: models.TagSourceAuto}
}

func manualTag(slug string) actions.ExerciseTagChoice {
	return actions.ExerciseTagChoice{Slug: slug, Source: models.TagSourceManual}
}

// assertExerciseTags checks an exercise's tags as everyone reads them: slug
// → source.
func assertExerciseTags(t *testing.T, client *laraveltest.Client, exerciseID uuid.UUID, want map[string]models.TagSource) {
	t.Helper()

	exercise, err := actions.FindExercise(client.Context(), exerciseID)
	if err != nil {
		t.Fatal(err)
	}

	got := make(map[string]models.TagSource, len(exercise.Tags))
	for _, tag := range exercise.Tags {
		got[tag.Slug] = tag.Join.Source
	}
	if !maps.Equal(got, want) {
		t.Fatalf("tags %v, want %v", got, want)
	}
}

func TestExerciseTagsAreSavedWithTheirSource(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	exercise, err := actions.CreateExercise(client.Context(), ruta.ID, actions.ExerciseFields{
		Name: "Kettlebell halo",
		Tags: []actions.ExerciseTagChoice{autoTag("shoulders"), autoTag("kettlebell"), manualTag("core")},
	})
	if err != nil {
		t.Fatal(err)
	}

	assertExerciseTags(t, client, exercise.ID, map[string]models.TagSource{
		"shoulders":  models.TagSourceAuto,
		"kettlebell": models.TagSourceAuto,
		"core":       models.TagSourceManual,
	})
}

func TestEditingAnExerciseReplacesItsTags(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	exercise, err := actions.CreateExercise(client.Context(), ruta.ID, actions.ExerciseFields{
		Name: "Kettlebell halo",
		Tags: []actions.ExerciseTagChoice{autoTag("shoulders"), autoTag("kettlebell"), manualTag("core")},
	})
	if err != nil {
		t.Fatal(err)
	}

	// The user confirms "shoulders", drops "core" and the name suggests "traps".
	_, err = actions.UpdateExercise(client.Context(), ruta.ID, exercise.ID, actions.ExerciseFields{
		Name: "Kettlebell halo shrug",
		Tags: []actions.ExerciseTagChoice{manualTag("shoulders"), autoTag("kettlebell"), autoTag("traps")},
	})
	if err != nil {
		t.Fatal(err)
	}
	assertExerciseTags(t, client, exercise.ID, map[string]models.TagSource{
		"shoulders":  models.TagSourceManual,
		"kettlebell": models.TagSourceAuto,
		"traps":      models.TagSourceAuto,
	})

	if _, err := actions.UpdateExercise(client.Context(), ruta.ID, exercise.ID, actions.ExerciseFields{Name: "Halo"}); err != nil {
		t.Fatal(err)
	}
	assertExerciseTags(t, client, exercise.ID, map[string]models.TagSource{})
}

func TestATagChosenTwiceIsSavedOnceAsManual(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	exercise, err := actions.CreateExercise(client.Context(), ruta.ID, actions.ExerciseFields{
		Name: "Kettlebell halo",
		Tags: []actions.ExerciseTagChoice{autoTag("core"), manualTag("core"), autoTag("core")},
	})
	if err != nil {
		t.Fatal(err)
	}

	assertExerciseTags(t, client, exercise.ID, map[string]models.TagSource{"core": models.TagSourceManual})
}

func TestExerciseTagsMustBeSeededTagsWithAKnownSource(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	_, err := actions.CreateExercise(client.Context(), ruta.ID, actions.ExerciseFields{
		Name: "Kettlebell halo",
		Tags: []actions.ExerciseTagChoice{autoTag("shoulders"), manualTag("neck")},
	})
	assertError(t, err, actions.ErrUnknownTag)
	_, err = actions.CreateExercise(client.Context(), ruta.ID, actions.ExerciseFields{
		Name: "Kettlebell halo",
		Tags: []actions.ExerciseTagChoice{{Slug: "shoulders", Source: "ai"}},
	})
	assertError(t, err, actions.ErrInvalidTagSource)
	client.AssertDatabaseMissing("exercises", db.Values{"name": "Kettlebell halo"})

	exercise, err := actions.CreateExercise(client.Context(), ruta.ID, actions.ExerciseFields{
		Name: "Kettlebell halo",
		Tags: []actions.ExerciseTagChoice{autoTag("shoulders")},
	})
	if err != nil {
		t.Fatal(err)
	}
	_, err = actions.UpdateExercise(client.Context(), ruta.ID, exercise.ID, actions.ExerciseFields{
		Name: "Renamed halo",
		Tags: []actions.ExerciseTagChoice{autoTag("Shoulders")},
	})
	assertError(t, err, actions.ErrUnknownTag)
	client.AssertDatabaseHas("exercises", db.Values{"id": exercise.ID, "name": "Kettlebell halo"})
	assertExerciseTags(t, client, exercise.ID, map[string]models.TagSource{"shoulders": models.TagSourceAuto})
}

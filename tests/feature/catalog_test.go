package feature_test

import (
	"context"
	"errors"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

type catalogCounts struct {
	Tags                 int64 `db:"tags"`
	Machines             int64 `db:"machines"`
	MachineTranslations  int64 `db:"machine_translations"`
	Exercises            int64 `db:"exercises"`
	ExerciseTranslations int64 `db:"exercise_translations"`
	ExerciseTags         int64 `db:"exercise_tags"`
}

func countCatalog(t *testing.T, client *laraveltest.Client) catalogCounts {
	t.Helper()

	counts, err := db.SelectOne[catalogCounts](client.Context(), `select
		(select count(*) from tags) as tags,
		(select count(*) from machines) as machines,
		(select count(*) from machine_translations) as machine_translations,
		(select count(*) from exercises) as exercises,
		(select count(*) from exercise_translations) as exercise_translations,
		(select count(*) from exercise_tags) as exercise_tags`)
	if err != nil {
		t.Fatal(err)
	}

	return counts
}

func countRows(t *testing.T, client *laraveltest.Client, query string, bindings ...any) int64 {
	t.Helper()

	count, err := db.SelectOne[int64](client.Context(), query, bindings...)
	if err != nil {
		t.Fatal(err)
	}

	return count
}

func createMachine(t *testing.T, client *laraveltest.Client, owner models.User, name string) models.Machine {
	t.Helper()

	machine, err := actions.CreateMachine(client.Context(), owner.ID, name)
	if err != nil {
		t.Fatal(err)
	}

	return machine
}

func createExercise(t *testing.T, client *laraveltest.Client, owner models.User, name string, machine *models.Machine) models.Exercise {
	t.Helper()

	fields := actions.ExerciseFields{Name: name}
	if machine != nil {
		fields.MachineID = &machine.ID
	}

	exercise, err := actions.CreateExercise(client.Context(), owner.ID, fields)
	if err != nil {
		t.Fatal(err)
	}

	return exercise
}

func seededExerciseID(t *testing.T, client *laraveltest.Client, name, machine string) uuid.UUID {
	t.Helper()

	id, err := db.SelectOne[uuid.UUID](client.Context(), `select exercises.id from exercises
		join machines on machines.id = exercises.machine_id
		where exercises.name = ? and machines.name = ? and exercises.created_by is null`, name, machine)
	if err != nil {
		t.Fatal(err)
	}

	return id
}

func assertError(t *testing.T, got, want error) {
	t.Helper()

	if !errors.Is(got, want) {
		t.Fatalf("got error %v, want %v", got, want)
	}
}

func TestSeedingTheCatalogTwiceAddsNothing(t *testing.T) {
	client := tests.New(t)

	client.Seed("catalog")
	first := countCatalog(t, client)
	client.Seed("catalog")

	if second := countCatalog(t, client); second != first {
		t.Fatalf("second seed changed the catalog: %+v, then %+v", first, second)
	}
	if first.Tags < 40 || first.Machines < 30 || first.Exercises < 60 {
		t.Fatalf("catalog is smaller than planned: %+v", first)
	}
}

func TestEverySeededEntryHasTagsAndBothLanguages(t *testing.T) {
	client := tests.New(t).Seed("catalog")

	checks := map[string]string{
		"exercises without tags": `select count(*) from exercises
			where not exists (select 1 from exercise_tags where exercise_id = exercises.id)`,
		"exercises without EN and LT names": `select count(*) from exercises
			where (select count(*) from exercise_translations where exercise_id = exercises.id and name <> '') <> 2`,
		"exercises without EN and LT descriptions": `select count(*) from exercises
			where (select count(*) from exercise_translations where exercise_id = exercises.id and description <> '') <> 2`,
		"machines without EN and LT names": `select count(*) from machines
			where (select count(*) from machine_translations where machine_id = machines.id and name <> '') <> 2`,
		"tags without EN and LT labels": "select count(*) from tags where label_en = '' or label_lt = ''",
	}
	for name, query := range checks {
		if count := countRows(t, client, query); count != 0 {
			t.Errorf("%s: %d", name, count)
		}
	}
}

func TestTheSeedHasTheEntriesLaterTasksRelyOn(t *testing.T) {
	client := tests.New(t).Seed("catalog")

	client.AssertDatabaseHas("exercise_translations", db.Values{"locale": "lt", "name": "Spaudimas gulint"})
	client.AssertDatabaseHas("exercise_translations", db.Values{"locale": "en", "name": "Bench press"})
	client.AssertDatabaseHas("machine_translations", db.Values{"locale": "en", "name": "Smith machine"})
	client.AssertDatabaseHas("machine_translations", db.Values{"locale": "lt", "name": "Hanteliai"})
	client.AssertDatabaseHas("machine_translations", db.Values{"locale": "en", "name": "Dumbbells"})
	for _, slug := range []string{"chest", "push", "legs", "quads", "back", "pull", "biceps", "triceps", "dumbbell", "barbell", "cable"} {
		client.AssertDatabaseHas("tags", db.Values{"slug": slug})
	}
	client.AssertDatabaseHas("tags", db.Values{"slug": "chest", "label_lt": "Krūtinė", "category": "muscle_group"})
}

func TestTheSameExerciseNameIsUniquePerMachine(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	cable, rowMachine := createMachine(t, client, ruta, "Cable"), createMachine(t, client, ruta, "Row machine")
	createExercise(t, client, ruta, "Bench Press", &cable)

	_, err := actions.CreateExercise(client.Context(), ruta.ID, actions.ExerciseFields{Name: "bench press", MachineID: &cable.ID})
	assertError(t, err, actions.ErrDuplicateExercise)

	createExercise(t, client, ruta, "bench press", &rowMachine)
	client.AssertDatabaseCount("exercises", 2)
}

func TestTheDatabaseRejectsADuplicateExerciseName(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	cable := createMachine(t, client, ruta, "Cable")
	createExercise(t, client, ruta, "Bench Press", &cable)

	err := db.Transaction(client.Context(), func(ctx context.Context) error {
		_, err := db.Exec(ctx, "insert into exercises (id, name, machine_id) values (?, ?, ?)", uuid.New(), "bench press", cable.ID)
		return err
	})

	if !db.IsUniqueViolation(err) {
		t.Fatalf("got %v, want a unique violation", err)
	}
}

func TestExerciseNamesIgnoreAccentsCaseAndSpacing(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	createExercise(t, client, ruta, "Ūkininko ėjimas", nil)

	_, err := actions.CreateExercise(client.Context(), ruta.ID, actions.ExerciseFields{Name: "  ukininko   EJIMAS "})
	assertError(t, err, actions.ErrDuplicateExercise)

	// Without a machine is a machine of its own, so the same name on one is fine.
	dumbbells := createMachine(t, client, ruta, "Dumbbells")
	createExercise(t, client, ruta, "ukininko ejimas", &dumbbells)
}

func TestMachineNamesAreUnique(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	_, err := actions.CreateMachine(client.Context(), ruta.ID, "smith  MACHINE")
	assertError(t, err, actions.ErrDuplicateMachine)

	machine := createMachine(t, client, ruta, " Žalia   rankena ")
	if machine.Name != "Žalia rankena" {
		t.Fatalf("stored name %q, want it trimmed with single spaces", machine.Name)
	}
	_, err = actions.CreateMachine(client.Context(), ruta.ID, "zalia rankena")
	assertError(t, err, actions.ErrDuplicateMachine)
}

func TestOnlyTheCreatorChangesAnExercise(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	exercise := createExercise(t, client, ruta, "Kettlebell halo", nil)

	_, err := actions.UpdateExercise(client.Context(), jonas.ID, exercise.ID, actions.ExerciseFields{Name: "Renamed"})
	assertError(t, err, actions.ErrNotCatalogOwner)
	assertError(t, actions.DeleteExercise(client.Context(), jonas.ID, exercise.ID), actions.ErrNotCatalogOwner)
	client.AssertDatabaseHas("exercises", db.Values{"id": exercise.ID, "name": "Kettlebell halo"})

	description := "Circle the kettlebell around your head."
	updated, err := actions.UpdateExercise(client.Context(), ruta.ID, exercise.ID, actions.ExerciseFields{Name: "Halo", Description: &description})
	if err != nil {
		t.Fatal(err)
	}
	if updated.Name != "Halo" || updated.Description == nil || *updated.Description != description {
		t.Fatalf("exercise not updated: %+v", updated)
	}
	if err := actions.DeleteExercise(client.Context(), ruta.ID, exercise.ID); err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseMissing("exercises", db.Values{"id": exercise.ID})
}

func TestOnlyTheCreatorChangesAMachine(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	machine := createMachine(t, client, ruta, "Belt squat machine")

	_, err := actions.RenameMachine(client.Context(), jonas.ID, machine.ID, "Renamed")
	assertError(t, err, actions.ErrNotCatalogOwner)
	assertError(t, actions.DeleteMachine(client.Context(), jonas.ID, machine.ID), actions.ErrNotCatalogOwner)
	client.AssertDatabaseHas("machines", db.Values{"id": machine.ID, "name": "Belt squat machine"})

	if _, err := actions.RenameMachine(client.Context(), ruta.ID, machine.ID, "Belt squat"); err != nil {
		t.Fatal(err)
	}
	if err := actions.DeleteMachine(client.Context(), ruta.ID, machine.ID); err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseMissing("machines", db.Values{"id": machine.ID})
}

func TestNobodyChangesSeededEntries(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	benchPress := seededExerciseID(t, client, "Bench press", "Barbell")
	barbell, err := model.Query[models.Machine]().WhereEq("name", "Barbell").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	_, err = actions.UpdateExercise(client.Context(), ruta.ID, benchPress, actions.ExerciseFields{Name: "Mine now"})
	assertError(t, err, actions.ErrNotCatalogOwner)
	assertError(t, actions.DeleteExercise(client.Context(), ruta.ID, benchPress), actions.ErrNotCatalogOwner)
	_, err = actions.RenameMachine(client.Context(), ruta.ID, barbell.ID, "Mine now")
	assertError(t, err, actions.ErrNotCatalogOwner)
}

func TestEveryoneReadsTheWholeCatalog(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	machine := createMachine(t, client, ruta, "Belt squat machine")
	exercise := createExercise(t, client, ruta, "Belt squat", &machine)

	found, err := actions.FindExercise(client.Context(), exercise.ID)
	if err != nil {
		t.Fatal(err)
	}
	if found.Machine == nil || found.Machine.Name != "Belt squat machine" || *found.CreatedBy != ruta.ID {
		t.Fatalf("another user's exercise read wrong: %+v", found)
	}

	seeded, err := actions.FindExercise(client.Context(), seededExerciseID(t, client, "Bench press", "Barbell"))
	if err != nil {
		t.Fatal(err)
	}
	if seeded.CreatedBy != nil || len(seeded.Tags) == 0 || len(seeded.Translations) != 2 || seeded.Translations[1].Name != "Spaudimas gulint" {
		t.Fatalf("seeded exercise read wrong: %+v", seeded)
	}

	_, err = actions.FindExercise(client.Context(), uuid.New())
	assertError(t, err, actions.ErrExerciseNotFound)
}

func TestAMachineThatExercisesUseCannotBeDeleted(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	machine := createMachine(t, client, ruta, "Belt squat machine")
	createExercise(t, client, ruta, "Belt squat", &machine)

	assertError(t, actions.DeleteMachine(client.Context(), ruta.ID, machine.ID), actions.ErrMachineInUse)
	client.AssertDatabaseHas("machines", db.Values{"id": machine.ID})
}

func TestAnExerciseUsedInASessionCannotBeDeleted(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	exercise := createExercise(t, client, ruta, "Belt squat", nil)
	// session_exercises arrives with E08-T01; until then a table stands in for
	// session_exercises with the same ON DELETE RESTRICT reference. The test's
	// transaction rolls it back with everything else...
	_, err := db.Exec(client.Context(),
		"create table session_exercises_stand_in (exercise_id uuid not null references exercises on delete restrict)")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(client.Context(), "insert into session_exercises_stand_in (exercise_id) values (?)", exercise.ID); err != nil {
		t.Fatal(err)
	}

	assertError(t, actions.DeleteExercise(client.Context(), ruta.ID, exercise.ID), actions.ErrExerciseInUse)
	client.AssertDatabaseHas("exercises", db.Values{"id": exercise.ID})

	if _, err := actions.UpdateExercise(client.Context(), ruta.ID, exercise.ID, actions.ExerciseFields{Name: "Belt squat (heavy)"}); err != nil {
		t.Fatal(err)
	}
}

func TestAnExerciseNeedsAnExistingMachine(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	missing := uuid.New()

	_, err := actions.CreateExercise(client.Context(), ruta.ID, actions.ExerciseFields{Name: "Belt squat", MachineID: &missing})
	assertError(t, err, actions.ErrMachineNotFound)
}

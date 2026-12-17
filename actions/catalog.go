package actions

import (
	"context"
	"errors"
	"maps"
	"slices"
	"strings"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"uuid"

	"app/models"
)

var (
	ErrMachineNotFound   = errors.New("machine not found")
	ErrExerciseNotFound  = errors.New("exercise not found")
	ErrNotCatalogOwner   = errors.New("catalog entry belongs to someone else")
	ErrDuplicateMachine  = errors.New("a machine with this name already exists")
	ErrDuplicateExercise = errors.New("this exercise already exists on this machine")
	ErrMachineInUse      = errors.New("machine is used by exercises")
	ErrExerciseInUse     = errors.New("exercise is used in sessions")
	ErrUnknownTag        = errors.New("no such tag")
	ErrInvalidTagSource  = errors.New("a tag's source is auto or manual")
)

// ExerciseFields are what a user sets on an exercise they create or edit.
type ExerciseFields struct {
	Name        string
	Description *string
	MachineID   *uuid.UUID
	// Tags are the exercise's complete set of tags: an edit replaces them.
	Tags []ExerciseTagChoice
}

// ExerciseTagChoice is a seeded tag on an exercise, with whether the form
// suggested it (autoTag() in resources/js/lib/tags) or the user chose it. The
// browser says which: the source only describes the user's own entry, so the
// server checks that it is valid but doesn't recompute the suggestions.
type ExerciseTagChoice struct {
	Slug   string           `json:"slug"`
	Source models.TagSource `json:"source"`
}

// MachineChoice is the machine FindOrCreateMachine picked, in the reader's
// language; IsCreated is false when it already existed.
type MachineChoice struct {
	Machine   MachineSummary `json:"machine"`
	IsCreated bool           `json:"isCreated"`
}

// ExerciseDetails is an exercise as every signed-in user reads it: with its
// machine, tags and, for seeded exercises, the EN and LT translations.
type ExerciseDetails struct {
	models.Exercise
	Translations []ExerciseTranslation `json:"translations"`
}

type ExerciseTranslation struct {
	Locale      string  `json:"locale" db:"locale"`
	Name        string  `json:"name" db:"name"`
	Description *string `json:"description" db:"description"`
}

// CreateMachine adds a machine created by userID. Names are unique ignoring
// case, accents and spacing, so "smith  machine" is a duplicate of "Smith
// machine", and a machine's translation counts as its name too ("hanteliai"
// is the seeded "Dumbbells" in Lithuanian): both are ErrDuplicateMachine.
func CreateMachine(ctx context.Context, userID int64, name string) (models.Machine, error) {
	machine := models.Machine{Name: canonicalName(name), CreatedBy: &userID}

	err := db.Transaction(ctx, func(ctx context.Context) error {
		if err := ensureNoMachineTranslationNamed(ctx, machine.Name, uuid.Nil()); err != nil {
			return err
		}

		return model.Create(ctx, &machine)
	})
	if err != nil {
		return models.Machine{}, machineWriteError(err)
	}

	return machine, nil
}

// FindOrCreateMachine is "Create “{name}”" in the machine picker: it adds a
// machine created by userID, or, when one already has that name in any
// language (ignoring case, accents and spacing), picks that one instead of
// failing, so the picker selects it.
func FindOrCreateMachine(ctx context.Context, userID int64, locale, name string) (MachineChoice, error) {
	machine, err := CreateMachine(ctx, userID, name)
	if errors.Is(err, ErrDuplicateMachine) {
		existingID, err := findMachineIDByName(ctx, name)
		if err != nil {
			return MachineChoice{}, err
		}

		existing, err := FindMachine(ctx, locale, existingID)

		return MachineChoice{Machine: existing}, err
	}
	if err != nil {
		return MachineChoice{}, err
	}

	created, err := FindMachine(ctx, locale, machine.ID)

	return MachineChoice{Machine: created, IsCreated: true}, err
}

// RenameMachine renames a machine; only its creator may, and seeded machines
// (no creator) can't be renamed by anyone...
func RenameMachine(ctx context.Context, userID int64, machineID uuid.UUID, name string) (models.Machine, error) {
	machine, err := db.TransactionValue(ctx, func(ctx context.Context) (models.Machine, error) {
		machine, err := findOwnMachine(ctx, userID, machineID)
		if err != nil {
			return models.Machine{}, err
		}

		name := canonicalName(name)
		if err := ensureNoMachineTranslationNamed(ctx, name, machine.ID); err != nil {
			return models.Machine{}, err
		}

		return machine, model.Update(ctx, &machine, db.Values{"name": name})
	})
	if err != nil {
		return models.Machine{}, machineWriteError(err)
	}

	return machine, nil
}

// DeleteMachine deletes a machine of userID that no exercise uses.
func DeleteMachine(ctx context.Context, userID int64, machineID uuid.UUID) error {
	err := db.Transaction(ctx, func(ctx context.Context) error {
		machine, err := findOwnMachine(ctx, userID, machineID)
		if err != nil {
			return err
		}

		return model.Delete(ctx, &machine)
	})
	if db.FailureOf(err) == db.ForeignKeyViolation {
		return ErrMachineInUse
	}

	return err
}

// CreateExercise adds an exercise created by userID. The name is unique per
// machine (and among exercises without one), ignoring case and accents...
// A seeded exercise's translation counts as its name too, as for machines.
func CreateExercise(ctx context.Context, userID int64, fields ExerciseFields) (models.Exercise, error) {
	exercise := models.Exercise{
		Name:        canonicalName(fields.Name),
		Description: canonicalDescription(fields.Description),
		MachineID:   fields.MachineID,
		CreatedBy:   &userID,
	}

	err := db.Transaction(ctx, func(ctx context.Context) error {
		if err := ensureNoExerciseTranslationNamed(ctx, exercise.Name, exercise.MachineID, uuid.Nil()); err != nil {
			return err
		}
		if err := model.Create(ctx, &exercise); err != nil {
			return err
		}

		return syncExerciseTags(ctx, &exercise, fields.Tags)
	})
	if err != nil {
		return models.Exercise{}, exerciseWriteError(err)
	}

	return exercise, nil
}

// UpdateExercise changes an exercise; only its creator may, and seeded
// exercises can't be changed by anyone...
func UpdateExercise(ctx context.Context, userID int64, exerciseID uuid.UUID, fields ExerciseFields) (models.Exercise, error) {
	exercise, err := db.TransactionValue(ctx, func(ctx context.Context) (models.Exercise, error) {
		exercise, err := findOwnExercise(ctx, userID, exerciseID)
		if err != nil {
			return models.Exercise{}, err
		}

		name := canonicalName(fields.Name)
		if err := ensureNoExerciseTranslationNamed(ctx, name, fields.MachineID, exercise.ID); err != nil {
			return models.Exercise{}, err
		}

		err = model.Update(ctx, &exercise, db.Values{
			"name":        name,
			"description": canonicalDescription(fields.Description),
			"machine_id":  fields.MachineID,
		})
		if err != nil {
			return models.Exercise{}, err
		}

		return exercise, syncExerciseTags(ctx, &exercise, fields.Tags)
	})
	if err != nil {
		return models.Exercise{}, exerciseWriteError(err)
	}

	return exercise, nil
}

// DeleteExercise deletes an exercise of userID. One that sessions use can
// only be edited: session_exercises (E08-T01) refers to it with ON DELETE
// RESTRICT, which the database enforces...
func DeleteExercise(ctx context.Context, userID int64, exerciseID uuid.UUID) error {
	err := db.Transaction(ctx, func(ctx context.Context) error {
		exercise, err := findOwnExercise(ctx, userID, exerciseID)
		if err != nil {
			return err
		}

		return model.Delete(ctx, &exercise)
	})
	if db.FailureOf(err) == db.ForeignKeyViolation {
		return ErrExerciseInUse
	}

	return err
}

// FindExercise reads any exercise: the catalog is shared by every user.
func FindExercise(ctx context.Context, exerciseID uuid.UUID) (ExerciseDetails, error) {
	exercise, err := model.Query[models.Exercise]().With("machine", "tags").WhereEq("id", exerciseID).First(ctx)
	if db.IsNotFound(err) {
		return ExerciseDetails{}, ErrExerciseNotFound
	}
	if err != nil {
		return ExerciseDetails{}, err
	}

	translations, err := db.Select[ExerciseTranslation](ctx,
		"select locale, name, description from exercise_translations where exercise_id = ? order by locale", exerciseID)
	if err != nil {
		return ExerciseDetails{}, err
	}

	return ExerciseDetails{Exercise: exercise, Translations: translations}, nil
}

func findOwnMachine(ctx context.Context, userID int64, machineID uuid.UUID) (models.Machine, error) {
	machine, err := model.Query[models.Machine]().WhereEq("id", machineID).LockForUpdate().First(ctx)
	if db.IsNotFound(err) {
		return models.Machine{}, ErrMachineNotFound
	}
	if err != nil {
		return models.Machine{}, err
	}
	if !machine.IsOwnedBy(userID) {
		return models.Machine{}, ErrNotCatalogOwner
	}

	return machine, nil
}

// ensureNoMachineTranslationNamed fails with ErrDuplicateMachine when a
// machine other than exceptID is called name in another language. Machines'
// own names are unique by index; translations are only seeded, so this check
// (not a constraint) covers them.
func ensureNoMachineTranslationNamed(ctx context.Context, name string, exceptID uuid.UUID) error {
	isTaken, err := db.SelectOne[bool](ctx, `select exists (
		select 1 from machine_translations
		where name_normalized = lower(f_unaccent(?)) and machine_id <> ?)`, name, exceptID)
	if err != nil {
		return err
	}
	if isTaken {
		return ErrDuplicateMachine
	}

	return nil
}

// findMachineIDByName finds the machine called name in any language: its
// own name first, else a translation.
func findMachineIDByName(ctx context.Context, name string) (uuid.UUID, error) {
	machineID, err := db.SelectOne[uuid.UUID](ctx, `
		with term as (select lower(f_unaccent(?)) as name_normalized)
		select machine_id from (
			select machines.id as machine_id, 1 as priority from machines, term
			where machines.name_normalized = term.name_normalized
			union all
			select machine_translations.machine_id, 2 from machine_translations, term
			where machine_translations.name_normalized = term.name_normalized
		) as named
		order by priority, machine_id
		limit 1`, canonicalName(name))
	if db.IsNotFound(err) {
		return uuid.UUID{}, ErrMachineNotFound
	}

	return machineID, err
}

// ensureNoExerciseTranslationNamed fails with ErrDuplicateExercise when an
// exercise other than exceptID on the same machine (or also without one) is
// called name in another language: "Spaudimas gulint" on the barbell is the
// seeded "Bench press". Exercises' own names are unique by index;
// translations are only seeded, so this check (not a constraint) covers them,
// as ensureNoMachineTranslationNamed does for machines.
func ensureNoExerciseTranslationNamed(ctx context.Context, name string, machineID *uuid.UUID, exceptID uuid.UUID) error {
	isTaken, err := db.SelectOne[bool](ctx, `select exists (
		select 1 from exercise_translations
		join exercises on exercises.id = exercise_translations.exercise_id
		where exercise_translations.name_normalized = lower(f_unaccent(?))
			and exercises.machine_id is not distinct from ?::uuid
			and exercises.id <> ?)`, name, machineID, exceptID)
	if err != nil {
		return err
	}
	if isTaken {
		return ErrDuplicateExercise
	}

	return nil
}

func findOwnExercise(ctx context.Context, userID int64, exerciseID uuid.UUID) (models.Exercise, error) {
	exercise, err := model.Query[models.Exercise]().WhereEq("id", exerciseID).LockForUpdate().First(ctx)
	if db.IsNotFound(err) {
		return models.Exercise{}, ErrExerciseNotFound
	}
	if err != nil {
		return models.Exercise{}, err
	}
	if !exercise.IsOwnedBy(userID) {
		return models.Exercise{}, ErrNotCatalogOwner
	}

	return exercise, nil
}

// syncExerciseTags makes choices the exercise's tags, with their sources. A
// slug chosen twice counts once, as manual if either says so.
func syncExerciseTags(ctx context.Context, exercise *models.Exercise, choices []ExerciseTagChoice) error {
	sources := make(map[string]models.TagSource, len(choices))
	for _, choice := range choices {
		if !choice.Source.IsValid() {
			return ErrInvalidTagSource
		}
		if sources[choice.Slug] != models.TagSourceManual {
			sources[choice.Slug] = choice.Source
		}
	}

	tags, err := model.Query[models.Tag]().WhereIn("slug", slices.Collect(maps.Keys(sources))).Get(ctx)
	if err != nil {
		return err
	}
	if len(tags) != len(sources) {
		return ErrUnknownTag
	}

	links := make(map[uuid.UUID]db.Values, len(tags))
	for _, tag := range tags {
		links[tag.ID] = db.Values{"source": sources[tag.Slug]}
	}
	_, err = model.SyncWith(ctx, exercise, "tags", links)

	return err
}

func machineWriteError(err error) error {
	if db.IsUniqueViolation(err) {
		return ErrDuplicateMachine
	}

	return err
}

func exerciseWriteError(err error) error {
	switch {
	case db.IsUniqueViolation(err):
		return ErrDuplicateExercise
	case db.FailureOf(err) == db.ForeignKeyViolation:
		return ErrMachineNotFound
	default:
		return err
	}
}

// canonicalName stores names trimmed with single spaces, the form uniqueness
// is checked on...
func canonicalName(name string) string {
	return strings.Join(strings.Fields(name), " ")
}

func canonicalDescription(description *string) *string {
	if description == nil {
		return nil
	}

	trimmed := strings.TrimSpace(*description)
	if trimmed == "" {
		return nil
	}

	return &trimmed
}

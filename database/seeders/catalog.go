package seeders

import (
	"context"
	"crypto/sha1"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"uuid"

	"app/models"
)

// catalogContent is the seeded catalog: tags, machines and exercises in EN
// and LT. Edit the JSON and run `db:seed catalog` (deploys run it) to change
// the catalog everywhere...
//
//go:embed catalog.json
var catalogContent []byte

type seededCatalog struct {
	// Popular lists exercise keys, most popular first: what the exercise
	// picker suggests to users who haven't logged any exercise yet.
	Popular   []string         `json:"popular"`
	Tags      []seededTag      `json:"tags"`
	Machines  []seededMachine  `json:"machines"`
	Exercises []seededExercise `json:"exercises"`
}

type seededTag struct {
	Slug     string             `json:"slug"`
	Category models.TagCategory `json:"category"`
	En       string             `json:"en"`
	Lt       string             `json:"lt"`
}

type seededMachine struct {
	Key string `json:"key"`
	En  string `json:"en"`
	Lt  string `json:"lt"`
}

type seededExercise struct {
	Key     string             `json:"key"`
	Machine *string            `json:"machine"`
	Tags    []string           `json:"tags"`
	En      seededExerciseText `json:"en"`
	Lt      seededExerciseText `json:"lt"`
}

type seededExerciseText struct {
	Name        string `json:"name"`
	Description string `json:"description"`
}

// catalog writes the seeded catalog and can run any number of times: rows are
// matched by ids derived from their keys (tags by slug) and brought in line
// with the JSON. Seeded rows have no creator, so no user edits are lost. A
// seeded name that a user's own entry already took is skipped, so a deploy
// never fails on user data...
func catalog(ctx context.Context) error {
	var content seededCatalog
	if err := json.Unmarshal(catalogContent, &content); err != nil {
		return fmt.Errorf("read catalog.json: %w", err)
	}

	tagIDs, err := seedTags(ctx, content.Tags)
	if err != nil {
		return err
	}

	machineIDs, err := seedMachines(ctx, content.Machines)
	if err != nil {
		return err
	}

	popularRanks, err := rankPopularExercises(content)
	if err != nil {
		return err
	}

	for _, exercise := range content.Exercises {
		if err := seedExercise(ctx, exercise, popularRanks[exercise.Key], machineIDs, tagIDs); err != nil {
			return fmt.Errorf("seed exercise %s: %w", exercise.Key, err)
		}
	}

	return nil
}

// rankPopularExercises numbers the popular exercises from 1, by their key.
func rankPopularExercises(content seededCatalog) (map[string]*int, error) {
	keys := make(map[string]bool, len(content.Exercises))
	for _, exercise := range content.Exercises {
		keys[exercise.Key] = true
	}

	ranks := make(map[string]*int, len(content.Popular))
	for index, key := range content.Popular {
		if !keys[key] {
			return nil, fmt.Errorf("popular exercise %q is not in the catalog", key)
		}
		rank := index + 1
		ranks[key] = &rank
	}

	return ranks, nil
}

func seedTags(ctx context.Context, tags []seededTag) (map[string]uuid.UUID, error) {
	rows := make([]db.Values, 0, len(tags))
	for _, tag := range tags {
		rows = append(rows, db.Values{
			"id":       seededID("tag", tag.Slug),
			"slug":     tag.Slug,
			"label_en": tag.En,
			"label_lt": tag.Lt,
			"category": tag.Category,
		})
	}
	if _, err := db.Table("tags").Upsert(ctx, rows, []string{"slug"}, []string{"label_en", "label_lt", "category"}); err != nil {
		return nil, fmt.Errorf("seed tags: %w", err)
	}

	type tagRow struct {
		ID   uuid.UUID `db:"id"`
		Slug string    `db:"slug"`
	}
	stored, err := db.Select[tagRow](ctx, "select id, slug from tags")
	if err != nil {
		return nil, err
	}

	tagIDs := make(map[string]uuid.UUID, len(stored))
	for _, tag := range stored {
		tagIDs[tag.Slug] = tag.ID
	}

	return tagIDs, nil
}

// seedMachines returns the id each machine key resolves to: the seeded row, or
// a user's machine of the same name when that took the name first...
func seedMachines(ctx context.Context, machines []seededMachine) (map[string]uuid.UUID, error) {
	now := date.Now(ctx)
	machineIDs := make(map[string]uuid.UUID, len(machines))

	for _, machine := range machines {
		id := seededID("machine", machine.Key)

		isSeeded, err := upsertSeededRow(ctx, "machines", id, db.Values{"name": machine.En}, now)
		if err != nil {
			return nil, fmt.Errorf("seed machine %s: %w", machine.Key, err)
		}
		if !isSeeded {
			existingID, err := db.SelectOne[uuid.UUID](ctx,
				"select id from machines where name_normalized = lower(f_unaccent(btrim(?)))", machine.En)
			if err != nil {
				return nil, fmt.Errorf("find machine %s: %w", machine.Key, err)
			}
			slog.WarnContext(ctx, "catalog seed: a user's machine already has this name; exercises use it", "machine", machine.En)
			machineIDs[machine.Key] = existingID

			continue
		}

		machineIDs[machine.Key] = id
		_, err = db.Table("machine_translations").Upsert(ctx, []db.Values{
			{"machine_id": id, "locale": "en", "name": machine.En},
			{"machine_id": id, "locale": "lt", "name": machine.Lt},
		}, []string{"machine_id", "locale"}, []string{"name"})
		if err != nil {
			return nil, fmt.Errorf("seed machine %s translations: %w", machine.Key, err)
		}
	}

	return machineIDs, nil
}

func seedExercise(ctx context.Context, exercise seededExercise, popularRank *int, machineIDs, tagIDs map[string]uuid.UUID) error {
	id := seededID("exercise", exercise.Key)

	var machineID *uuid.UUID
	if exercise.Machine != nil {
		resolved, isKnown := machineIDs[*exercise.Machine]
		if !isKnown {
			return fmt.Errorf("unknown machine %q", *exercise.Machine)
		}
		machineID = &resolved
	}

	isSeeded, err := upsertSeededRow(ctx, "exercises", id, db.Values{
		"name":         exercise.En.Name,
		"description":  exercise.En.Description,
		"machine_id":   machineID,
		"popular_rank": popularRank,
	}, date.Now(ctx))
	if err != nil {
		return err
	}
	if !isSeeded {
		slog.WarnContext(ctx, "catalog seed: a user's exercise already has this name on this machine; skipped", "exercise", exercise.En.Name)

		return nil
	}

	_, err = db.Table("exercise_translations").Upsert(ctx, []db.Values{
		{"exercise_id": id, "locale": "en", "name": exercise.En.Name, "description": exercise.En.Description},
		{"exercise_id": id, "locale": "lt", "name": exercise.Lt.Name, "description": exercise.Lt.Description},
	}, []string{"exercise_id", "locale"}, []string{"name", "description"})
	if err != nil {
		return err
	}

	return syncSeededTags(ctx, id, exercise.Tags, tagIDs)
}

// upsertSeededRow inserts the seeded row, or updates it when it exists and is
// still seeded (no creator). It reports false when the row isn't there because
// a user's row holds the same unique name...
func upsertSeededRow(ctx context.Context, table string, id uuid.UUID, values db.Values, now time.Time) (bool, error) {
	inserted := db.Values{"id": id, "created_at": now, "updated_at": now}
	for column, value := range values {
		inserted[column] = value
	}
	if _, err := db.Table(table).InsertOrIgnore(ctx, inserted); err != nil {
		return false, err
	}

	changed := db.Values{"updated_at": now}
	differences := make([]string, 0, len(values))
	bindings := make([]any, 0, len(values))
	for column, value := range values {
		changed[column] = value
		differences = append(differences, column+" is distinct from ?")
		bindings = append(bindings, value)
	}
	_, err := db.Table(table).
		WhereEq("id", id).
		WhereNull("created_by").
		WhereRaw("("+strings.Join(differences, " or ")+")", bindings...).
		Update(ctx, changed)
	if err != nil {
		return false, err
	}

	return db.Table(table).WhereEq("id", id).Exists(ctx)
}

func syncSeededTags(ctx context.Context, exerciseID uuid.UUID, slugs []string, tagIDs map[string]uuid.UUID) error {
	if len(slugs) == 0 {
		return errors.New("no tags")
	}

	rows := make([]db.Values, 0, len(slugs))
	ids := make([]uuid.UUID, 0, len(slugs))
	for _, slug := range slugs {
		tagID, isKnown := tagIDs[slug]
		if !isKnown {
			return fmt.Errorf("unknown tag %q", slug)
		}
		rows = append(rows, db.Values{"exercise_id": exerciseID, "tag_id": tagID, "source": models.TagSourceManual})
		ids = append(ids, tagID)
	}

	if _, err := db.Table("exercise_tags").InsertOrIgnore(ctx, rows...); err != nil {
		return err
	}

	_, err := db.Table("exercise_tags").WhereEq("exercise_id", exerciseID).WhereNotIn("tag_id", ids).Delete(ctx)

	return err
}

// catalogNamespace keeps seeded ids stable across databases, so the same
// seeded exercise has the same id everywhere...
var catalogNamespace = uuid.MustParse("3b7f0b8e-6a52-4c4e-9a0d-2f1c5e8d7a41")

// seededID is a version 5 (SHA-1, name-based) UUID of kind and key.
func seededID(kind, key string) uuid.UUID {
	hash := sha1.New()
	hash.Write(catalogNamespace[:])
	hash.Write([]byte(kind + ":" + key))

	var id uuid.UUID
	copy(id[:], hash.Sum(nil))
	id[6] = (id[6] & 0x0f) | 0x50
	id[8] = (id[8] & 0x3f) | 0x80

	return id
}

package migrations

import (
	"context"

	"go.laravel.com/schema"
)

// The exercise catalog: machines, exercises, tags and the translations of
// seeded entries. Names are unique ignoring case, accents and surrounding
// spaces (name_normalized); an exercise name is unique per machine, so "Seated
// row" may exist on a cable and on a row machine...
func createCatalogTables(ctx context.Context) error {
	steps := []func(context.Context) error{
		createMachinesTable,
		createMachineTranslationsTable,
		createExercisesTable,
		createExerciseTranslationsTable,
		createTagsTable,
		createExerciseTagsTable,
	}

	for _, step := range steps {
		if err := step(ctx); err != nil {
			return err
		}
	}

	return execAll(ctx, []string{
		"create index if not exists machines_name_search_index on machines using gin (name_normalized gin_trgm_ops)",
		"create index if not exists machine_translations_name_search_index on machine_translations using gin (name_normalized gin_trgm_ops)",
		"create index if not exists exercises_name_search_index on exercises using gin (name_normalized gin_trgm_ops)",
		"create index if not exists exercise_translations_name_search_index on exercise_translations using gin (name_normalized gin_trgm_ops)",
		// A null machine_id would never collide in a plain unique index, so it counts as one more machine...
		`create unique index if not exists exercises_name_machine_unique
			on exercises (name_normalized, coalesce(machine_id, '00000000-0000-0000-0000-000000000000'::uuid))`,
	})
}

const normalizedName = "lower(f_unaccent(btrim(name)))"

func createMachinesTable(ctx context.Context) error {
	return createTableIfMissing(ctx, "machines", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.Text("name")
		table.Text("name_normalized").StoredAs(normalizedName).Unique()
		table.ForeignID("created_by").Nullable().References("users").NullOnDelete()
		table.Timestamps()

		table.Index("created_by")
		table.Check("machines_name_canonical", "name <> '' and name = btrim(name)")
	})
}

func createMachineTranslationsTable(ctx context.Context) error {
	return createTableIfMissing(ctx, "machine_translations", func(table *schema.Blueprint) {
		table.ForeignUUID("machine_id").References("machines").CascadeOnDelete()
		table.String("locale").Length(2)
		table.Text("name")
		table.Text("name_normalized").StoredAs(normalizedName)

		table.Primary("machine_id", "locale")
		table.Check("machine_translations_locale_supported", "locale in ('lt', 'en')")
		table.Check("machine_translations_name_canonical", "name <> '' and name = btrim(name)")
	})
}

func createExercisesTable(ctx context.Context) error {
	return createTableIfMissing(ctx, "exercises", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.Text("name")
		table.Text("name_normalized").StoredAs(normalizedName)
		table.Text("description").Nullable()
		// Restrict: a machine that exercises use can't be deleted...
		table.ForeignUUID("machine_id").Nullable().References("machines").RestrictOnDelete()
		table.ForeignID("created_by").Nullable().References("users").NullOnDelete()
		table.Timestamps()

		table.Index("machine_id")
		table.Index("created_by")
		table.Check("exercises_name_canonical", "name <> '' and name = btrim(name)")
		table.Check("exercises_description_not_blank", "btrim(description) <> ''")
	})
}

func createExerciseTranslationsTable(ctx context.Context) error {
	return createTableIfMissing(ctx, "exercise_translations", func(table *schema.Blueprint) {
		table.ForeignUUID("exercise_id").References("exercises").CascadeOnDelete()
		table.String("locale").Length(2)
		table.Text("name")
		table.Text("name_normalized").StoredAs(normalizedName)
		table.Text("description").Nullable()

		table.Primary("exercise_id", "locale")
		table.Check("exercise_translations_locale_supported", "locale in ('lt', 'en')")
		table.Check("exercise_translations_name_canonical", "name <> '' and name = btrim(name)")
	})
}

func createTagsTable(ctx context.Context) error {
	return createTableIfMissing(ctx, "tags", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.String("slug").Length(40).Unique()
		table.Text("label_en")
		table.Text("label_lt")
		table.Enum("category", "muscle_group", "movement", "equipment")

		table.Check("tags_slug_format", "slug ~ '^[a-z][a-z0-9_]*$'")
	})
}

func createExerciseTagsTable(ctx context.Context) error {
	return createTableIfMissing(ctx, "exercise_tags", func(table *schema.Blueprint) {
		table.ForeignUUID("exercise_id").References("exercises").CascadeOnDelete()
		table.ForeignUUID("tag_id").References("tags").CascadeOnDelete()
		table.Enum("source", "auto", "manual").Default("manual")

		table.Primary("exercise_id", "tag_id")
		table.Index("tag_id")
	})
}

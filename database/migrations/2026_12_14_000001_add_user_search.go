package migrations

import (
	"context"

	"go.laravel.com/db"
)

// Buddy search matches display names ignoring case and accents ("Ąžuolas"
// finds "azuolas"), by a prefix of the name or of any word in it, so a
// trigram index on the unaccented, lowercase name...
func addUserSearch(ctx context.Context) error {
	statements := []string{
		"create extension if not exists pg_trgm",
		"create extension if not exists unaccent",
		// unaccent() is only STABLE; pinning the dictionary makes it safe as IMMUTABLE for indexes...
		`create or replace function f_unaccent(value text) returns text
			language sql immutable strict parallel safe
			as $$ select public.unaccent('public.unaccent'::regdictionary, value) $$`,
		"create index users_name_search_index on users using gin (lower(f_unaccent(name)) gin_trgm_ops)",
	}

	for _, statement := range statements {
		if _, err := db.Exec(ctx, statement); err != nil {
			return err
		}
	}

	return nil
}

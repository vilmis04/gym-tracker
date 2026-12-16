package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createUsersTable(ctx context.Context) error {
	return schema.Create(ctx, "users", func(table *schema.Blueprint) {
		table.ID()
		table.String("name")
		table.String("email").Unique()
		table.Timestamp("email_verified_at").Nullable()
		table.String("password").Nullable()
		table.RememberToken()
		table.String("provider").Nullable()
		table.String("provider_id").Nullable()
		table.Text("avatar_url").Nullable()
		table.String("locale").Length(2).Default("lt")
		table.String("theme").Length(6).Default("system")
		table.String("invite_code").Length(16).Unique()
		table.Timestamp("preferences_updated_at").Nullable()
		table.Timestamps()

		table.Unique("provider", "provider_id")
		table.Check("users_name_not_blank", "btrim(name) <> ''")
		table.Check("users_email_canonical", "email = lower(btrim(email)) and email <> ''")
		table.Check("users_avatar_url_https", "avatar_url ~ '^https://'")
		table.Check("users_locale_supported", "locale in ('lt', 'en')")
		table.Check("users_theme_supported", "theme in ('light', 'dark', 'system')")
	})
}

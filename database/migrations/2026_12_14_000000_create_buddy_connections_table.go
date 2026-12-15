package migrations

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

// Buddy requests and friendships, one row per pair of users whatever the
// direction: requester_id sent the request, addressee_id answers it...
func createBuddyConnectionsTable(ctx context.Context) error {
	err := schema.Create(ctx, "buddy_connections", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignID("requester_id").References("users").CascadeOnDelete()
		table.ForeignID("addressee_id").References("users").CascadeOnDelete()
		table.Enum("status", "pending", "accepted", "declined").Default("pending")
		table.Timestamp("responded_at").Nullable()
		table.Timestamps()

		table.Index("requester_id")
		table.Index("addressee_id")
		table.Check("buddy_connections_not_self", "requester_id <> addressee_id")
		table.Check("buddy_connections_responded_at_matches_status", "(status = 'pending') = (responded_at is null)")
	})
	if err != nil {
		return err
	}

	_, err = db.Exec(ctx, `create unique index buddy_connections_pair_unique
		on buddy_connections (least(requester_id, addressee_id), greatest(requester_id, addressee_id))`)

	return err
}

package commands

import (
	"context"
	"flag"
	"fmt"
	"strconv"

	laravel "go.laravel.com"
	"go.laravel.com/console"

	"app/actions"
)

// DeleteAccounts deletes accounts as their owners do in Settings: again,
// after restoring a backup made before they did, or for someone who asks and
// can't sign in any more (docs/deployment.md → Restore).
type DeleteAccounts struct {
	force bool
}

func (*DeleteAccounts) Name() string { return "account:delete" }
func (*DeleteAccounts) Description() string {
	return "Delete accounts for good, as their owners can in Settings"
}

func (*DeleteAccounts) Arguments() []laravel.Argument {
	return []laravel.Argument{{Name: "ID", Description: "The ids of the users", Required: true, Many: true}}
}

func (command *DeleteAccounts) Flags(flags *flag.FlagSet) {
	flags.BoolVar(&command.force, "force", false, "Don't ask before deleting")
}

func (command *DeleteAccounts) Run(ctx context.Context, c *console.Console) error {
	userIDs := make([]int64, 0, len(c.Args))
	for _, argument := range c.Args {
		userID, err := strconv.ParseInt(argument, 10, 64)
		if err != nil {
			return fmt.Errorf("%q isn't a user id", argument)
		}
		userIDs = append(userIDs, userID)
	}

	// A mistyped id must stop the command before it deletes the others.
	unknownIDs, err := actions.FindUnknownUserIDs(ctx, userIDs)
	if err != nil {
		return err
	}
	if len(unknownIDs) > 0 {
		return fmt.Errorf("nothing was deleted: there are no users %v", unknownIDs)
	}

	if !command.force {
		isConfirmed, err := c.Confirm(ctx, fmt.Sprintf("Delete %d accounts for good?", len(userIDs)), false)
		if err != nil {
			return err
		}
		if !isConfirmed {
			c.Warn("Nothing was deleted.")

			return console.Exit(1)
		}
	}

	for _, userID := range userIDs {
		if err := actions.DeleteAccount(ctx, userID); err != nil {
			return fmt.Errorf("deleting user %d: %w", userID, err)
		}
		c.Successf("Deleted user %d.", userID)
	}

	return nil
}

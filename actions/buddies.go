package actions

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/event"
	"go.laravel.com/model"

	"app/events"
	"app/models"
)

var (
	ErrBuddyRequestToSelf = errors.New("buddy request to self")
	ErrUserNotFound       = errors.New("user not found")
	ErrConnectionNotFound = errors.New("buddy connection not found")
)

// SendOutcome is what sending a buddy request did. Sending again, or to a
// buddy, isn't a failure: the outcome tells the sender the current state...
type SendOutcome struct {
	Status    string     `json:"status"`
	AllowedAt *time.Time `json:"allowedAt,omitempty"`
}

// SendBuddyRequest sends a request from userID to targetID atomically per
// pair: a new request, or, when the target had already asked, accepts theirs
// so both become buddies at once. A decline keeps the requester out for
// DeclineCooldown; the user who declined may ask the other way at any time.
func SendBuddyRequest(ctx context.Context, userID, targetID int64) (SendOutcome, error) {
	if userID == targetID {
		return SendOutcome{}, ErrBuddyRequestToSelf
	}

	return db.TransactionValue(ctx, func(ctx context.Context) (SendOutcome, error) {
		exists, err := model.Query[models.User]().WhereEq("id", targetID).Exists(ctx)
		if err != nil {
			return SendOutcome{}, err
		}
		if !exists {
			return SendOutcome{}, ErrUserNotFound
		}

		// Serializes A → B and B → A arriving at the same time...
		if _, err := db.Exec(ctx, "select pg_advisory_xact_lock(hashtextextended(?, 0))", pairKey(userID, targetID)); err != nil {
			return SendOutcome{}, err
		}

		existing, err := pairQuery(userID, targetID).LockForUpdate().First(ctx)
		if db.IsNotFound(err) {
			connection := models.BuddyConnection{RequesterID: userID, AddresseeID: targetID, Status: models.BuddyPending}
			err := model.Create(ctx, &connection)
			if db.FailureOf(err) == db.ForeignKeyViolation {
				// The target's account was deleted since the check above.
				return SendOutcome{}, ErrUserNotFound
			}
			if err != nil {
				return SendOutcome{}, err
			}

			return SendOutcome{Status: "requested"}, connectionChanged(ctx, connection)
		}
		if err != nil {
			return SendOutcome{}, err
		}

		return resend(ctx, &existing, userID, targetID)
	})
}

func resend(ctx context.Context, existing *models.BuddyConnection, userID, targetID int64) (SendOutcome, error) {
	switch {
	case existing.Status == models.BuddyAccepted:
		return SendOutcome{Status: "already_buddies"}, nil
	case existing.Status == models.BuddyPending && existing.RequesterID == userID:
		return SendOutcome{Status: "already_requested"}, nil
	case existing.Status == models.BuddyPending:
		if err := answer(ctx, existing, models.BuddyAccepted); err != nil {
			return SendOutcome{}, err
		}

		return SendOutcome{Status: "became_buddies"}, nil
	}

	now := date.Now(ctx)
	if existing.RequesterID == userID && existing.RespondedAt != nil {
		allowedAt := existing.RespondedAt.Add(models.DeclineCooldown)
		if now.Before(allowedAt) {
			allowedAt = allowedAt.UTC()

			return SendOutcome{Status: "cooldown", AllowedAt: &allowedAt}, nil
		}
	}

	err := model.Update(ctx, existing, db.Values{
		"requester_id": userID,
		"addressee_id": targetID,
		"status":       models.BuddyPending,
		"responded_at": nil,
		"created_at":   now,
	})
	if err != nil {
		return SendOutcome{}, err
	}

	return SendOutcome{Status: "requested"}, connectionChanged(ctx, *existing)
}

// AnswerBuddyRequest accepts or declines the pending request requesterID
// sent to userID. Only the addressee answers; a declined row stays so the
// requester waits out the cooldown, and to them it simply disappears...
func AnswerBuddyRequest(ctx context.Context, userID, requesterID int64, status models.BuddyStatus) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		connection, err := model.Query[models.BuddyConnection]().
			WhereEq("requester_id", requesterID).
			WhereEq("addressee_id", userID).
			WhereEq("status", models.BuddyPending).
			LockForUpdate().
			First(ctx)
		if db.IsNotFound(err) {
			return ErrConnectionNotFound
		}
		if err != nil {
			return err
		}

		return answer(ctx, &connection, status)
	})
}

func answer(ctx context.Context, connection *models.BuddyConnection, status models.BuddyStatus) error {
	err := model.Update(ctx, connection, db.Values{"status": status, "responded_at": date.Now(ctx)})
	if err != nil {
		return err
	}

	return connectionChanged(ctx, *connection)
}

// CancelBuddyRequest deletes the pending request userID sent to addresseeID.
// An accepted connection is removed with RemoveBuddy instead, and a declined
// one keeps its cooldown...
func CancelBuddyRequest(ctx context.Context, userID, addresseeID int64) error {
	return deleteConnection(ctx, model.Query[models.BuddyConnection]().
		WhereEq("requester_id", userID).
		WhereEq("addressee_id", addresseeID).
		WhereEq("status", models.BuddyPending), true)
}

// RemoveBuddy deletes an accepted connection of userID. Removing one that is
// already gone succeeds: there is nothing left to remove...
func RemoveBuddy(ctx context.Context, userID int64, connectionID string) error {
	return deleteConnection(ctx, model.Query[models.BuddyConnection]().
		WhereEq("id", connectionID).
		WhereEq("status", models.BuddyAccepted).
		WhereGroup(func(query *model.Builder[models.BuddyConnection]) *model.Builder[models.BuddyConnection] {
			return query.WhereEq("requester_id", userID).OrWhereEq("addressee_id", userID)
		}), false)
}

func deleteConnection(ctx context.Context, query *model.Builder[models.BuddyConnection], mustExist bool) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		connection, err := query.LockForUpdate().First(ctx)
		if db.IsNotFound(err) {
			if mustExist {
				return ErrConnectionNotFound
			}

			return nil
		}
		if err != nil {
			return err
		}

		if err := model.Delete(ctx, &connection); err != nil {
			return err
		}

		return dispatchChange(ctx, connection, true)
	})
}

func connectionChanged(ctx context.Context, connection models.BuddyConnection) error {
	return dispatchChange(ctx, connection, false)
}

func dispatchChange(ctx context.Context, connection models.BuddyConnection, deleted bool) error {
	users, err := model.Query[models.User]().
		WhereIn("id", []int64{connection.RequesterID, connection.AddresseeID}).
		Get(ctx)
	if err != nil {
		return err
	}

	names := make(map[int64]string, len(users))
	for _, user := range users {
		names[user.ID] = user.Name
	}

	changed := events.NewBuddyConnectionChanged(connection, names[connection.RequesterID], names[connection.AddresseeID], deleted)

	return event.Dispatch(ctx, changed)
}

func pairQuery(firstID, secondID int64) *model.Builder[models.BuddyConnection] {
	return model.Query[models.BuddyConnection]().
		WhereRaw("least(requester_id, addressee_id) = ?", min(firstID, secondID)).
		WhereRaw("greatest(requester_id, addressee_id) = ?", max(firstID, secondID))
}

func pairKey(firstID, secondID int64) string {
	return fmt.Sprintf("buddy-pair:%d:%d", min(firstID, secondID), max(firstID, secondID))
}

// UserResult is another user as search and invite links show them, with
// their relation to the signed-in user; never an email...
type UserResult struct {
	ID          string               `json:"id"`
	DisplayName string               `json:"displayName"`
	AvatarURL   *string              `json:"avatarUrl"`
	Relation    models.BuddyRelation `json:"relation"`
}

const SearchMinQueryLength = 3

// SearchUsers finds people userID may add: an exact (case-insensitive) email,
// or a prefix of the display name or any word in it of at least 3
// characters, ignoring case and accents. Email matches first, then by name;
// never the caller, at most 20 rows...
func SearchUsers(ctx context.Context, userID int64, query string) ([]UserResult, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return []UserResult{}, nil
	}

	email := strings.ToLower(query)
	canMatchName := len([]rune(query)) >= SearchMinQueryLength
	pattern := escapeLike(strings.ToLower(query))

	type row struct {
		ID          int64   `db:"id"`
		Name        string  `db:"name"`
		AvatarURL   *string `db:"avatar_url"`
		RequesterID *int64  `db:"requester_id"`
		Status      *string `db:"status"`
	}

	rows, err := db.Select[row](ctx, `
		select users.id, users.name, users.avatar_url, connection.requester_id, connection.status
		from users
		left join buddy_connections as connection
			on least(connection.requester_id, connection.addressee_id) = least(users.id, ?)
			and greatest(connection.requester_id, connection.addressee_id) = greatest(users.id, ?)
		where users.id <> ?
			and (
				users.email = ?
				or (? and (
					lower(f_unaccent(users.name)) like lower(f_unaccent(?)) || '%'
					or lower(f_unaccent(users.name)) like '% ' || lower(f_unaccent(?)) || '%'
				))
			)
		order by users.email = ? desc, users.name, users.id
		limit 20`,
		userID, userID, userID, email, canMatchName, pattern, pattern, email)
	if err != nil {
		return nil, err
	}

	results := make([]UserResult, 0, len(rows))
	for _, found := range rows {
		var connection *models.BuddyConnection
		if found.Status != nil {
			connection = &models.BuddyConnection{RequesterID: *found.RequesterID, Status: models.BuddyStatus(*found.Status)}
		}

		results = append(results, UserResult{
			ID:          formatID(found.ID),
			DisplayName: found.Name,
			AvatarURL:   found.AvatarURL,
			Relation:    connection.RelationTo(userID),
		})
	}

	return results, nil
}

func escapeLike(value string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(value)
}

// Invite is where a buddy invite link leads: invalid for an unknown,
// regenerated or malformed code, own for the user's own link, else found...
type Invite struct {
	Status  string      `json:"status"`
	Inviter *UserResult `json:"inviter,omitempty"`
}

// FindInvite looks up the user whose invite code is code...
func FindInvite(ctx context.Context, userID int64, code string) (Invite, error) {
	if !IsInviteCode(code) {
		return Invite{Status: "invalid"}, nil
	}

	inviter, err := model.Query[models.User]().WhereEq("invite_code", code).First(ctx)
	if db.IsNotFound(err) {
		return Invite{Status: "invalid"}, nil
	}
	if err != nil {
		return Invite{}, err
	}
	if inviter.ID == userID {
		return Invite{Status: "own"}, nil
	}

	connection, err := pairQuery(userID, inviter.ID).First(ctx)
	if err != nil && !db.IsNotFound(err) {
		return Invite{}, err
	}

	var found *models.BuddyConnection
	if err == nil {
		found = &connection
	}

	return Invite{Status: "found", Inviter: &UserResult{
		ID:          formatID(inviter.ID),
		DisplayName: inviter.Name,
		AvatarURL:   inviter.AvatarURL,
		Relation:    found.RelationTo(userID),
	}}, nil
}

func IsInviteCode(code string) bool {
	if len(code) != 16 {
		return false
	}

	for _, character := range code {
		isLetter := character >= 'a' && character <= 'z' || character >= 'A' && character <= 'Z'
		isDigit := character >= '0' && character <= '9'
		if !isLetter && !isDigit && character != '-' && character != '_' {
			return false
		}
	}

	return true
}

// RegenerateInviteCode gives the user a new invite code, so links and QR
// codes shared before find nobody from now on...
func RegenerateInviteCode(ctx context.Context, user *models.User) (string, error) {
	code := models.NewInviteCode()
	if err := model.Update(ctx, user, db.Values{"invite_code": code}); err != nil {
		return "", err
	}

	return code, nil
}

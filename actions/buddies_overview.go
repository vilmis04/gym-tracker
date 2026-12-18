package actions

import (
	"context"
	"strconv"
	"time"

	"go.laravel.com/model"

	"app/models"
)

// BuddyUser is another user as the request cards and lists show them...
type BuddyUser struct {
	ID          string  `json:"id"`
	DisplayName string  `json:"displayName"`
	AvatarURL   *string `json:"avatarUrl"`
}

type BuddyRequest struct {
	ConnectionID string    `json:"connectionId"`
	User         BuddyUser `json:"user"`
	SentAt       time.Time `json:"sentAt"`
}

type Buddy struct {
	ConnectionID          string     `json:"connectionId"`
	User                  BuddyUser  `json:"user"`
	BuddiesSince          time.Time  `json:"buddiesSince"`
	LastTrainedTogetherAt *time.Time `json:"lastTrainedTogetherAt"`
}

// BuddiesOverview is everything the Buddies page shows, read in two queries
// (the connections, and when the user last trained with each buddy):
// requests newest first, buddies unordered (the page sorts them in the
// user's language). Declined rows are left out...
type BuddiesOverview struct {
	IncomingRequests []BuddyRequest `json:"incomingRequests"`
	OutgoingRequests []BuddyRequest `json:"outgoingRequests"`
	Buddies          []Buddy        `json:"buddies"`
}

func LoadBuddiesOverview(ctx context.Context, userID int64) (BuddiesOverview, error) {
	connections, err := loadConnections(ctx, userID, models.BuddyPending, models.BuddyAccepted)
	if err != nil {
		return BuddiesOverview{}, err
	}
	trainedTogether, err := lastTrainedTogether(ctx, userID)
	if err != nil {
		return BuddiesOverview{}, err
	}

	overview := BuddiesOverview{IncomingRequests: []BuddyRequest{}, OutgoingRequests: []BuddyRequest{}, Buddies: []Buddy{}}
	for _, connection := range connections {
		isRequester := connection.RequesterID == userID
		user := NewBuddyUser(otherUser(connection, userID))

		switch {
		case connection.Status == models.BuddyAccepted:
			overview.Buddies = append(overview.Buddies, newBuddy(connection, userID, trainedTogether))
		case isRequester:
			overview.OutgoingRequests = append(overview.OutgoingRequests, BuddyRequest{connection.ID.String(), user, connection.CreatedAt})
		default:
			overview.IncomingRequests = append(overview.IncomingRequests, BuddyRequest{connection.ID.String(), user, connection.CreatedAt})
		}
	}

	return overview, nil
}

// ListBuddies is the user's buddies, unordered (the page sorts them in the
// user's language), as the Buddies page lists them.
func ListBuddies(ctx context.Context, userID int64) ([]Buddy, error) {
	connections, err := loadConnections(ctx, userID, models.BuddyAccepted)
	if err != nil {
		return nil, err
	}
	trainedTogether, err := lastTrainedTogether(ctx, userID)
	if err != nil {
		return nil, err
	}

	buddies := make([]Buddy, 0, len(connections))
	for _, connection := range connections {
		buddies = append(buddies, newBuddy(connection, userID, trainedTogether))
	}

	return buddies, nil
}

// CountIncomingBuddyRequests counts the requests waiting for userID's answer...
func CountIncomingBuddyRequests(ctx context.Context, userID int64) (int, error) {
	return model.Query[models.BuddyConnection]().
		WhereEq("addressee_id", userID).
		WhereEq("status", models.BuddyPending).
		Count(ctx)
}

func loadConnections(ctx context.Context, userID int64, statuses ...models.BuddyStatus) ([]models.BuddyConnection, error) {
	return model.Query[models.BuddyConnection]().
		With("requester", "addressee").
		WhereGroup(func(query *model.Builder[models.BuddyConnection]) *model.Builder[models.BuddyConnection] {
			return query.WhereEq("requester_id", userID).OrWhereEq("addressee_id", userID)
		}).
		WhereIn("status", statuses).
		OrderByDesc("created_at").
		OrderByDesc("id").
		Get(ctx)
}

func otherUser(connection models.BuddyConnection, userID int64) models.User {
	if connection.RequesterID == userID {
		return *connection.Addressee
	}

	return *connection.Requester
}

// newBuddy is an accepted connection as a buddy, with when the two last
// completed a session together (trainedTogether, from lastTrainedTogether).
func newBuddy(connection models.BuddyConnection, userID int64, trainedTogether map[int64]time.Time) Buddy {
	other := otherUser(connection, userID)
	buddy := Buddy{
		ConnectionID: connection.ID.String(),
		User:         NewBuddyUser(other),
		BuddiesSince: *connection.RespondedAt,
	}
	if startedAt, ok := trainedTogether[other.ID]; ok {
		buddy.LastTrainedTogetherAt = &startedAt
	}

	return buddy
}

func NewBuddyUser(user models.User) BuddyUser {
	return BuddyUser{ID: formatID(user.ID), DisplayName: user.Name, AvatarURL: user.AvatarURL}
}

func formatID(id int64) string {
	return strconv.FormatInt(id, 10)
}

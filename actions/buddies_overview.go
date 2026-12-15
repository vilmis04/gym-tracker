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

// BuddiesOverview is everything the Buddies page shows, read in one query:
// requests newest first, buddies unordered (the page sorts them in the
// user's language). Declined rows are left out...
type BuddiesOverview struct {
	IncomingRequests []BuddyRequest `json:"incomingRequests"`
	OutgoingRequests []BuddyRequest `json:"outgoingRequests"`
	Buddies          []Buddy        `json:"buddies"`
}

func LoadBuddiesOverview(ctx context.Context, userID int64) (BuddiesOverview, error) {
	connections, err := model.Query[models.BuddyConnection]().
		With("Requester", "Addressee").
		WhereGroup(func(query *model.Builder[models.BuddyConnection]) *model.Builder[models.BuddyConnection] {
			return query.WhereEq("requester_id", userID).OrWhereEq("addressee_id", userID)
		}).
		WhereIn("status", []models.BuddyStatus{models.BuddyPending, models.BuddyAccepted}).
		OrderByDesc("created_at").
		OrderByDesc("id").
		Get(ctx)
	if err != nil {
		return BuddiesOverview{}, err
	}

	overview := BuddiesOverview{IncomingRequests: []BuddyRequest{}, OutgoingRequests: []BuddyRequest{}, Buddies: []Buddy{}}
	for _, connection := range connections {
		isRequester := connection.RequesterID == userID
		other := connection.Requester
		if isRequester {
			other = connection.Addressee
		}
		user := NewBuddyUser(*other)

		switch {
		case connection.Status == models.BuddyAccepted:
			overview.Buddies = append(overview.Buddies, Buddy{
				ConnectionID: connection.ID.String(),
				User:         user,
				BuddiesSince: *connection.RespondedAt,
			})
		case isRequester:
			overview.OutgoingRequests = append(overview.OutgoingRequests, BuddyRequest{connection.ID.String(), user, connection.CreatedAt})
		default:
			overview.IncomingRequests = append(overview.IncomingRequests, BuddyRequest{connection.ID.String(), user, connection.CreatedAt})
		}
	}

	return overview, nil
}

// CountIncomingBuddyRequests counts the requests waiting for userID's answer...
func CountIncomingBuddyRequests(ctx context.Context, userID int64) (int, error) {
	return model.Query[models.BuddyConnection]().
		WhereEq("addressee_id", userID).
		WhereEq("status", models.BuddyPending).
		Count(ctx)
}

func NewBuddyUser(user models.User) BuddyUser {
	return BuddyUser{ID: formatID(user.ID), DisplayName: user.Name, AvatarURL: user.AvatarURL}
}

func formatID(id int64) string {
	return strconv.FormatInt(id, 10)
}

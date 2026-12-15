package models

import (
	"time"

	"uuid"
)

type BuddyStatus string

const (
	BuddyPending  BuddyStatus = "pending"
	BuddyAccepted BuddyStatus = "accepted"
	BuddyDeclined BuddyStatus = "declined"
)

// BuddyRelation is how another user relates to the signed-in user. A
// declined request reads as none for both sides...
type BuddyRelation string

const (
	RelationNone       BuddyRelation = "none"
	RelationPendingOut BuddyRelation = "pending_out"
	RelationPendingIn  BuddyRelation = "pending_in"
	RelationBuddy      BuddyRelation = "buddy"
)

// DeclineCooldown is how long a declined requester waits before asking again.
const DeclineCooldown = 30 * 24 * time.Hour

// BuddyConnection is one row per pair of users, whatever the direction.
// Removing a buddy or cancelling a request deletes the row...
type BuddyConnection struct {
	ID          uuid.UUID   `json:"id"`
	RequesterID int64       `json:"requesterId"`
	AddresseeID int64       `json:"addresseeId"`
	Status      BuddyStatus `json:"status"`
	RespondedAt *time.Time  `json:"respondedAt"`
	CreatedAt   time.Time   `json:"createdAt"`
	UpdatedAt   time.Time   `json:"updatedAt"`

	Requester *User `json:"-" model:"belongs_to"`
	Addressee *User `json:"-" model:"belongs_to"`
}

func (c BuddyConnection) OtherUserID(userID int64) int64 {
	if c.RequesterID == userID {
		return c.AddresseeID
	}

	return c.RequesterID
}

// RelationTo is the connection as userID sees it...
func (c *BuddyConnection) RelationTo(userID int64) BuddyRelation {
	if c == nil {
		return RelationNone
	}

	switch {
	case c.Status == BuddyAccepted:
		return RelationBuddy
	case c.Status == BuddyPending && c.RequesterID == userID:
		return RelationPendingOut
	case c.Status == BuddyPending:
		return RelationPendingIn
	default:
		return RelationNone
	}
}

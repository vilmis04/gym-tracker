package events

import (
	"fmt"
	"strconv"
	"time"

	"go.laravel.com/broadcast"

	"app/models"
)

// BuddyConnectionChanged tells both users of a connection that it changed,
// so their open pages refresh and show a toast for a new or accepted
// request. Both may see each other's names while the connection exists...
type BuddyConnectionChanged struct {
	ConnectionID  string             `json:"connectionId"`
	RequesterID   string             `json:"requesterId"`
	AddresseeID   string             `json:"addresseeId"`
	RequesterName string             `json:"requesterName"`
	AddresseeName string             `json:"addresseeName"`
	Status        models.BuddyStatus `json:"status"`
	Deleted       bool               `json:"deleted"`
	CreatedAt     time.Time          `json:"createdAt"`
	RespondedAt   *time.Time         `json:"respondedAt"`
}

func NewBuddyConnectionChanged(connection models.BuddyConnection, requesterName, addresseeName string, deleted bool) BuddyConnectionChanged {
	return BuddyConnectionChanged{
		ConnectionID:  connection.ID.String(),
		RequesterID:   strconv.FormatInt(connection.RequesterID, 10),
		AddresseeID:   strconv.FormatInt(connection.AddresseeID, 10),
		RequesterName: requesterName,
		AddresseeName: addresseeName,
		Status:        connection.Status,
		Deleted:       deleted,
		CreatedAt:     connection.CreatedAt,
		RespondedAt:   connection.RespondedAt,
	}
}

func (e BuddyConnectionChanged) BroadcastOn() []broadcast.Channel {
	return []broadcast.Channel{UserChannel(e.RequesterID), UserChannel(e.AddresseeID)}
}

func UserChannel(userID string) broadcast.Channel {
	return broadcast.Private(fmt.Sprintf("users.%s", userID))
}

// BuddyAccountDeleted tells the users who had a connection with a deleted
// account that it is gone, so their open pages refresh. It says nothing about
// whose account it was: queued and failed broadcasts are kept for a while.
type BuddyAccountDeleted struct {
	// UserIDs are who hears it, not part of the broadcast.
	UserIDs []string `json:"-"`
}

func (e BuddyAccountDeleted) BroadcastOn() []broadcast.Channel {
	channels := make([]broadcast.Channel, 0, len(e.UserIDs))
	for _, userID := range e.UserIDs {
		channels = append(channels, UserChannel(userID))
	}

	return channels
}

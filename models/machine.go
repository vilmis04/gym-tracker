package models

import (
	"time"

	"uuid"
)

// Machine is a machine or piece of equipment exercises are done on. Seeded
// machines have no creator ("Gym Tracker") and nobody may change them...
type Machine struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	CreatedBy *int64    `json:"createdBy"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

func (m Machine) IsOwnedBy(userID int64) bool {
	return isCreator(m.CreatedBy, userID)
}

func isCreator(createdBy *int64, userID int64) bool {
	return createdBy != nil && *createdBy == userID
}

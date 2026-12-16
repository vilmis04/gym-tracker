package models

import (
	"time"

	"uuid"
)

// Exercise is a catalog entry, shared by every user. The name is unique per
// machine ignoring case and accents (name_normalized, which the database
// computes, so it isn't a field here)...
type Exercise struct {
	ID          uuid.UUID  `json:"id"`
	Name        string     `json:"name"`
	Description *string    `json:"description"`
	MachineID   *uuid.UUID `json:"machineId"`
	CreatedBy   *int64     `json:"createdBy"`
	CreatedAt   time.Time  `json:"createdAt"`
	UpdatedAt   time.Time  `json:"updatedAt"`

	Machine *Machine      `json:"machine,omitzero" model:"belongs_to"`
	Tags    []ExerciseTag `json:"tags,omitzero" model:"belongs_to_many,table=exercise_tags"`
}

func (e Exercise) IsOwnedBy(userID int64) bool {
	return isCreator(e.CreatedBy, userID)
}

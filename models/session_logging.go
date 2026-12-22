package models

import (
	"time"

	"go.laravel.com/numeric"
	"uuid"
)

// SessionExercise is an exercise in a gym session, in the session's order.
// The database appends it (position) and records who added it.
type SessionExercise struct {
	ID         uuid.UUID `json:"id"`
	SessionID  uuid.UUID `json:"sessionId"`
	ExerciseID uuid.UUID `json:"exerciseId"`
	Position   int       `json:"position"`
	AddedBy    *int64    `json:"addedBy"`
	CreatedAt  time.Time `json:"createdAt"`
	UpdatedAt  time.Time `json:"updatedAt"`
}

// SessionSet is one participant's set of a session exercise. The database
// numbers a participant's sets 1..n (again after a delete), fills session_id
// and exercise_id and records who typed the values (recorded_by, nil once that user is gone).
type SessionSet struct {
	ID                uuid.UUID `json:"id"`
	SessionExerciseID uuid.UUID `json:"sessionExerciseId"`
	SessionID         uuid.UUID `json:"sessionId"`
	// ExerciseID is the session exercise's, denormalized (E08-T03) for the
	// last attempt.
	ExerciseID uuid.UUID       `json:"exerciseId"`
	UserID     int64           `json:"userId"`
	SetNumber  int             `json:"setNumber"`
	WeightKg   numeric.Decimal `json:"weightKg"`
	Reps       int             `json:"reps"`
	RecordedBy *int64          `json:"recordedBy"`
	CreatedAt  time.Time       `json:"createdAt"`
	UpdatedAt  time.Time       `json:"updatedAt"`
}

// SessionExerciseNote is one participant's note on a session exercise; any
// member may write it (updated_by).
type SessionExerciseNote struct {
	SessionExerciseID uuid.UUID `json:"sessionExerciseId"`
	SessionID         uuid.UUID `json:"sessionId"`
	UserID            int64     `json:"userId"`
	Note              string    `json:"note"`
	UpdatedBy         *int64    `json:"updatedBy"`
	CreatedAt         time.Time `json:"createdAt"`
	UpdatedAt         time.Time `json:"updatedAt"`
}

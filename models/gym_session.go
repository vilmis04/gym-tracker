package models

import (
	"time"

	"uuid"
)

// SessionStatus moves planned → active | cancelled, active → completed |
// cancelled and completed → active (reopen inside the edit window); the
// database refuses every other change (check_gym_session_change()).
type SessionStatus string

const (
	SessionPlanned   SessionStatus = "planned"
	SessionActive    SessionStatus = "active"
	SessionCompleted SessionStatus = "completed"
	SessionCancelled SessionStatus = "cancelled"
)

type ParticipantRole string

const (
	RoleOwner       ParticipantRole = "owner"
	RoleParticipant ParticipantRole = "participant"
)

// InviteStatus is where a participant stands. Only accepted participants are
// members (they see the session and log in it); invited users see it too.
type InviteStatus string

const (
	InviteInvited  InviteStatus = "invited"
	InviteAccepted InviteStatus = "accepted"
	InviteDeclined InviteStatus = "declined"
	InviteLeft     InviteStatus = "left"
	InviteRemoved  InviteStatus = "removed"
)

// GymSession is a workout one user owns and buddies join. The database sets
// started_at and completed_at when the status changes, and adds the owner as
// an accepted participant when the session is created.
type GymSession struct {
	ID uuid.UUID `json:"id"`
	// OwnerID is nil once its owner's account was deleted and only people
	// who had left the session logged in it (E10-T05): nobody opens it.
	OwnerID     *int64        `json:"ownerId"`
	Title       *string       `json:"title"`
	ScheduledAt time.Time     `json:"scheduledAt"`
	StartedAt   *time.Time    `json:"startedAt"`
	CompletedAt *time.Time    `json:"completedAt"`
	Status      SessionStatus `json:"status"`
	Location    *string       `json:"location"`
	CreatedAt   time.Time     `json:"createdAt"`
	UpdatedAt   time.Time     `json:"updatedAt"`
	// DeletedParticipantCount is how many of its accepted participants
	// deleted their account after it started ("Deleted user").
	DeletedParticipantCount int `json:"deletedParticipantCount" db:",default"`
}

func (s GymSession) IsOwnedBy(userID int64) bool {
	return s.OwnerID != nil && *s.OwnerID == userID
}

// IsOpen is whether people can still join: the session hasn't ended.
func (s GymSession) IsOpen() bool {
	return s.Status == SessionPlanned || s.Status == SessionActive
}

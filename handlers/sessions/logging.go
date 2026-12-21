package sessions

import (
	"strconv"

	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"
	"uuid"

	"app/actions"
	"app/models"
	"app/support/respond"
	"app/support/result"
)

// The session page's exercise list (E08-T02): adding, removing and moving
// the exercises of a session. Any member does all three while the session is
// editable (cancelled: CONFLICT, locked: LOCKED).

// exerciseInput is the exercise **Add exercise** picked or created.
type exerciseInput struct {
	ExerciseID string `json:"exerciseId"`
}

func (f *exerciseInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.ExerciseID, rule.Required, rule.UUID),
	)
}

// AddExercise appends an exercise to {session} and answers the new session
// exercise's id. One already in the session is CONFLICT (the page opens its
// card), an unknown exercise NOT_FOUND.
func AddExercise(r *web.Request) *web.Response {
	sessionID, err := uuid.Parse(r.PathValue("session"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	form, err := r.Validate[exerciseInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}
	exerciseID, err := uuid.Parse(form.ExerciseID)
	if err != nil {
		return result.Fail(result.Validation)
	}

	sessionExercise, err := actions.AddSessionExercise(r, models.CurrentUser(r).ID, sessionID, exerciseID)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(map[string]string{"id": sessionExercise.ID.String()})
}

// RemoveExercise takes {sessionExercise} out of its session with everyone's
// sets and notes. One holding a former participant's sets or notes stays
// (CONFLICT); one removed meanwhile is NOT_FOUND.
func RemoveExercise(r *web.Request) *web.Response {
	sessionExerciseID, err := uuid.Parse(r.PathValue("sessionExercise"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	if err := actions.RemoveSessionExercise(r, models.CurrentUser(r).ID, sessionExerciseID); err != nil {
		return respond.Error(err)
	}

	return result.OK(nil)
}

// positionInput is where **Move up** / **Move down** or a drag puts an
// exercise: its 1-based place in the session's order.
type positionInput struct {
	Position int `json:"position"`
}

func (f *positionInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Position, rule.Required, rule.Min(1)),
	)
}

// MoveExercise moves {sessionExercise} to the position asked for in its
// session's order (past the end: last), for everyone.
func MoveExercise(r *web.Request) *web.Response {
	sessionExerciseID, err := uuid.Parse(r.PathValue("sessionExercise"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	form, err := r.Validate[positionInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}
	if err := actions.MoveSessionExercise(r, models.CurrentUser(r).ID, sessionExerciseID, form.Position); err != nil {
		return respond.Error(err)
	}

	return result.OK(nil)
}

// LastAttempts answers the last attempt (E08-T03, D6) of each accepted
// participant of {session} at each of its exercises, or at ?exercise=, for a
// member: [{exerciseId, participants: [{userId, lastAttempt}]}], lastAttempt
// null for someone who never did it. ?user= keeps those participants;
// anyone else asked for is left out. A malformed ?exercise= or ?user= is
// VALIDATION (not dropped, which would widen the answer).
func LastAttempts(r *web.Request) *web.Response {
	sessionID, err := uuid.Parse(r.PathValue("session"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	query := r.URL.Query()
	filter := actions.LastAttemptsFilter{}
	if exercise := query.Get("exercise"); exercise != "" {
		exerciseID, err := uuid.Parse(exercise)
		if err != nil {
			return result.Fail(result.Validation)
		}
		filter.ExerciseID = &exerciseID
	}
	if users, isFiltered := query["user"]; isFiltered {
		filter.ParticipantIDs = make([]int64, 0, len(users))
		for _, user := range users {
			participantID, err := strconv.ParseInt(user, 10, 64)
			if err != nil {
				return result.Fail(result.Validation)
			}
			filter.ParticipantIDs = append(filter.ParticipantIDs, participantID)
		}
	}

	attempts, err := actions.ViewSessionLastAttempts(r, models.CurrentUser(r).ID, sessionID, filter)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(attempts)
}

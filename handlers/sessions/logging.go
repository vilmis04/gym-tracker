package sessions

import (
	"slices"
	"strconv"

	"go.laravel.com/numeric"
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

// setInput is a set's values as the card's **Add set** row or an inline
// edit sends them: the weight as a decimal string ("57.5"), so it is never
// rounded through a float.
type setInput struct {
	WeightKg string `json:"weightKg"`
	Reps     int    `json:"reps"`
}

func (f *setInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.WeightKg, rule.Required, rule.Numeric, rule.DecimalBetween(0, 2)),
		rule.Field(&f.Reps, rule.Required, rule.Between(1, 999)),
	)
}

// newSetInput is a set to log: whose it is and, optionally, the id the
// client chose for it (Retry sends the same id, so the set is saved once).
type newSetInput struct {
	WeightKg      string `json:"weightKg"`
	Reps          int    `json:"reps"`
	ID            string `json:"id"`
	ParticipantID string `json:"participantId"`
}

func (f *newSetInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.WeightKg, rule.Required, rule.Numeric, rule.DecimalBetween(0, 2)),
		rule.Field(&f.Reps, rule.Required, rule.Between(1, 999)),
		rule.Field(&f.ParticipantID, rule.Required),
	)
}

// LogSet adds a participant's next set to {sessionExercise} (E08-T04) and
// answers it as the page shows sets. Any member logs for any member (D2);
// someone who isn't one (any more) is CONFLICT, a removed exercise
// NOT_FOUND. Sending the same id again answers the saved set.
func LogSet(r *web.Request) *web.Response {
	sessionExerciseID, err := uuid.Parse(r.PathValue("sessionExercise"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	form, err := r.Validate[newSetInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}
	values, err := parseSetValues(setInput{WeightKg: form.WeightKg, Reps: form.Reps})
	if err != nil {
		return result.Fail(result.Validation)
	}
	participantIDs, err := parseUserIDs([]string{form.ParticipantID})
	if err != nil {
		return result.Fail(result.Validation)
	}
	setID := uuid.New()
	if form.ID != "" {
		if setID, err = uuid.Parse(form.ID); err != nil {
			return result.Fail(result.Validation)
		}
	}

	set, err := actions.LogSetWithID(r, models.CurrentUser(r).ID, setID, sessionExerciseID, participantIDs[0], values)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(actions.NewSessionLogSet(set))
}

// maxSetsPerBatch bounds **Copy all** (a last attempt's sets): far more
// than anyone logs of one exercise, small enough for one transaction.
const maxSetsPerBatch = 50

// batchSetInput is one set of LogSets, with the id the client chose for it.
type batchSetInput struct {
	ID       string `json:"id"`
	WeightKg string `json:"weightKg"`
	Reps     int    `json:"reps"`
}

func (f *batchSetInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.ID, rule.Required, rule.UUID),
		rule.Field(&f.WeightKg, rule.Required, rule.Numeric, rule.DecimalBetween(0, 2)),
		rule.Field(&f.Reps, rule.Required, rule.Between(1, 999)),
	)
}

// setsInput is LogSets' body: whose sets they are, in order.
type setsInput struct {
	ParticipantID string          `json:"participantId"`
	Sets          []batchSetInput `json:"sets"`
}

func (f *setsInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.ParticipantID, rule.Required),
		rule.Field(&f.Sets, rule.Required, rule.Max(maxSetsPerBatch)),
	)
}

// LogSets adds several of a participant's next sets to {sessionExercise} at
// once, in the order sent (E08-T05's **Copy all**), and answers them: all or
// none, each idempotent by its id as in LogSet. The same id twice is
// VALIDATION.
func LogSets(r *web.Request) *web.Response {
	sessionExerciseID, err := uuid.Parse(r.PathValue("sessionExercise"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	form, err := r.Validate[setsInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}
	participantIDs, err := parseUserIDs([]string{form.ParticipantID})
	if err != nil {
		return result.Fail(result.Validation)
	}
	newSets := make([]actions.NewSet, 0, len(form.Sets))
	for _, input := range form.Sets {
		setID, err := uuid.Parse(input.ID)
		if err != nil || slices.ContainsFunc(newSets, func(newSet actions.NewSet) bool { return newSet.ID == setID }) {
			return result.Fail(result.Validation)
		}
		values, err := parseSetValues(setInput{WeightKg: input.WeightKg, Reps: input.Reps})
		if err != nil {
			return result.Fail(result.Validation)
		}
		newSets = append(newSets, actions.NewSet{ID: setID, Values: values})
	}

	sets, err := actions.LogSets(r, models.CurrentUser(r).ID, sessionExerciseID, participantIDs[0], newSets)
	if err != nil {
		return respond.Error(err)
	}

	answer := make([]actions.SessionLogSet, 0, len(sets))
	for _, set := range sets {
		answer = append(answer, actions.NewSessionLogSet(set))
	}

	return result.OK(answer)
}

// UpdateSet changes {set}'s weight and reps and answers it. A deleted set is
// NOT_FOUND; a former participant's set stays as it was (CONFLICT).
func UpdateSet(r *web.Request) *web.Response {
	setID, err := uuid.Parse(r.PathValue("set"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	form, err := r.Validate[setInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}
	values, err := parseSetValues(form)
	if err != nil {
		return result.Fail(result.Validation)
	}

	set, err := actions.UpdateSet(r, models.CurrentUser(r).ID, setID, values)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(actions.NewSessionLogSet(set))
}

// DeleteSet deletes {set}; the participant's later sets move up a number.
// One deleted meanwhile is NOT_FOUND.
func DeleteSet(r *web.Request) *web.Response {
	setID, err := uuid.Parse(r.PathValue("set"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	if err := actions.DeleteSet(r, models.CurrentUser(r).ID, setID); err != nil {
		return respond.Error(err)
	}

	return result.OK(nil)
}

// maxWeightKg is session_sets.weight_kg numeric(6,2)'s largest value.
var maxWeightKg = numeric.MustParse("9999.99")

// parseSetValues reads the weight exactly; outside 0..9999.99 kg is
// refused here rather than by the table's check.
func parseSetValues(input setInput) (actions.SetValues, error) {
	weightKg, err := numeric.Parse(input.WeightKg)
	if err != nil {
		return actions.SetValues{}, err
	}
	if weightKg.Sign() < 0 || weightKg.Cmp(maxWeightKg) > 0 {
		return actions.SetValues{}, actions.ErrInvalidSetValues
	}

	return actions.SetValues{WeightKg: weightKg, Reps: input.Reps}, nil
}

// noteInput is a participant's note as the card's note field sends it; a
// blank one deletes the note. Present is required so that a body without
// the field can't delete a note by accident.
type noteInput struct {
	Note string `json:"note"`
}

func (f *noteInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Note, rule.Present),
	)
}

// SaveNote sets {participant}'s note on {sessionExercise} (E08-T06) and
// answers it as the page shows notes, or null when a blank note deleted it.
// Any member writes any member's note (D2); the last save wins. Over 1000
// characters (after trimming) is VALIDATION, someone who isn't a member
// CONFLICT, a removed exercise NOT_FOUND.
func SaveNote(r *web.Request) *web.Response {
	sessionExerciseID, err := uuid.Parse(r.PathValue("sessionExercise"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	participantIDs, err := parseUserIDs([]string{r.PathValue("participant")})
	if err != nil {
		return result.Fail(result.NotFound)
	}
	form, err := r.Validate[noteInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}

	user := models.CurrentUser(r)
	note, err := actions.SaveSessionExerciseNote(r, user.ID, sessionExerciseID, participantIDs[0], form.Note)
	if err != nil {
		return respond.Error(err)
	}
	if note == nil {
		return result.OK(nil)
	}

	editor := actions.NewBuddyUser(*user)

	return result.OK(actions.NewSessionLogNote(*note, &editor))
}

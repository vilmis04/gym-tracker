package actions

import (
	"context"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/numeric"
	"uuid"

	"app/models"
)

// accountExportVersion changes with the shape of AccountExport, for whoever
// reads the files with a program.
const accountExportVersion = 1

// AccountExport is everything the app keeps about a user, as the file
// Settings downloads (E10-T05). Buddies are named and nothing else; other
// people's sets and names in shared sessions are theirs, so they aren't here.
type AccountExport struct {
	FormatVersion int                `json:"formatVersion"`
	ExportedAt    time.Time          `json:"exportedAt"`
	Profile       ExportedProfile    `json:"profile"`
	Buddies       []ExportedBuddy    `json:"buddies"`
	Sessions      []ExportedSession  `json:"sessions"`
	Exercises     []ExportedExercise `json:"exercisesCreated"`
	Machines      []ExportedMachine  `json:"machinesCreated"`
}

type ExportedProfile struct {
	Name      string    `json:"name"`
	Email     string    `json:"email"`
	AvatarURL *string   `json:"avatarUrl"`
	Language  string    `json:"language"`
	Theme     string    `json:"theme"`
	CreatedAt time.Time `json:"createdAt"`
	// InstallHintShownAt is when Home suggested adding the app to the home screen.
	InstallHintShownAt *time.Time `json:"installHintShownAt"`
}

type ExportedBuddy struct {
	Name string `json:"name"`
}

// ExportedSession is a session the user takes part in, or left with sets or
// notes in it; of those, title and location aren't theirs to see any more.
type ExportedSession struct {
	ID            uuid.UUID              `json:"-"`
	Title         *string                `json:"title"`
	Location      *string                `json:"location"`
	Status        models.SessionStatus   `json:"status"`
	Role          models.ParticipantRole `json:"role"`
	Participation models.InviteStatus    `json:"participation"`
	ScheduledAt   time.Time              `json:"scheduledAt"`
	StartedAt     *time.Time             `json:"startedAt"`
	CompletedAt   *time.Time             `json:"completedAt"`
	// Exercises are those the user has sets or a note of.
	Exercises []ExportedSessionExercise `json:"exercises" db:"-"`
}

type ExportedSessionExercise struct {
	Name    string        `json:"name"`
	Machine *string       `json:"machine"`
	Sets    []ExportedSet `json:"sets"`
	Note    *string       `json:"note"`
}

type ExportedSet struct {
	SetNumber int `json:"setNumber"`
	// WeightKg encodes as a string such as "62.50".
	WeightKg numeric.Decimal `json:"weightKg"`
	Reps     int             `json:"reps"`
	LoggedAt time.Time       `json:"loggedAt"`
}

type ExportedExercise struct {
	Name        string            `json:"name"`
	Description *string           `json:"description"`
	Machine     *string           `json:"machine"`
	Tags        db.JSON[[]string] `json:"tags"`
	CreatedAt   time.Time         `json:"createdAt"`
}

type ExportedMachine struct {
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"createdAt"`
}

// ExportAccount reads user's own data, with the catalog's names in locale.
func ExportAccount(ctx context.Context, user models.User, locale string) (AccountExport, error) {
	export := AccountExport{
		FormatVersion: accountExportVersion,
		ExportedAt:    utcNow(ctx),
		Profile: ExportedProfile{
			Name: user.Name, Email: user.Email, AvatarURL: user.AvatarURL,
			Language: user.Locale, Theme: user.Theme, CreatedAt: user.CreatedAt,
			InstallHintShownAt: user.InstallHintShownAt,
		},
	}

	var err error
	if export.Buddies, err = selectExported[ExportedBuddy](ctx, `
		select users.name
		from buddy_connections
		join users on users.id = case when requester_id = ? then addressee_id else requester_id end
		where (requester_id = ? or addressee_id = ?) and status = 'accepted'
		order by users.name, users.id`, user.ID, user.ID, user.ID); err != nil {
		return AccountExport{}, err
	}
	if export.Sessions, err = exportSessions(ctx, user.ID, locale); err != nil {
		return AccountExport{}, err
	}
	if export.Exercises, err = selectExported[ExportedExercise](ctx, `
		select exercises.name, exercises.description, coalesce(machine_translation.name, machines.name) as machine,
			coalesce((
				select json_agg(case when ? = 'lt' then tags.label_lt else tags.label_en end order by tags.category, tags.slug)
				from exercise_tags
				join tags on tags.id = exercise_tags.tag_id
				where exercise_tags.exercise_id = exercises.id
			), '[]') as tags,
			exercises.created_at
		from exercises
		left join machines on machines.id = exercises.machine_id
		left join machine_translations as machine_translation
			on machine_translation.machine_id = machines.id and machine_translation.locale = ?
		where exercises.created_by = ?
		order by exercises.created_at, exercises.id`, locale, locale, user.ID); err != nil {
		return AccountExport{}, err
	}
	if export.Machines, err = selectExported[ExportedMachine](ctx,
		"select name, created_at from machines where created_by = ? order by created_at, id", user.ID); err != nil {
		return AccountExport{}, err
	}

	return export, nil
}

// exportedLogRow is one of the user's sets, or, without a set, their note, in
// an exercise of a session. Every set repeats the exercise's note.
type exportedLogRow struct {
	SessionID         uuid.UUID
	SessionExerciseID uuid.UUID
	ExerciseName      string
	MachineName       *string
	Note              *string
	SetNumber         *int
	WeightKg          *numeric.Decimal
	Reps              *int
	LoggedAt          *time.Time
}

func exportSessions(ctx context.Context, userID int64, locale string) ([]ExportedSession, error) {
	sessions, err := selectExported[ExportedSession](ctx, `
		select session.id, session.status, own.role, own.invite_status as participation,
			case when own.invite_status = 'accepted' then session.title end as title,
			case when own.invite_status = 'accepted' then session.location end as location,
			session.scheduled_at, session.started_at, session.completed_at
		from session_participants as own
		join gym_sessions as session on session.id = own.session_id
		where own.user_id = ? and (
			own.invite_status = 'accepted'
			or exists (select 1 from session_sets where session_id = session.id and user_id = own.user_id)
			or exists (select 1 from session_exercise_notes where session_id = session.id and user_id = own.user_id)
		)
		order by coalesce(session.started_at, session.scheduled_at), session.id`, userID)
	if err != nil {
		return nil, err
	}

	rows, err := db.Select[exportedLogRow](ctx, `
		select session_exercise.session_id, session_exercise.id as session_exercise_id,
			coalesce(exercise_translation.name, exercises.name) as exercise_name,
			coalesce(machine_translation.name, machines.name) as machine_name,
			noted.note, logged.set_number, logged.weight_kg, logged.reps, logged.created_at as logged_at
		from session_exercises as session_exercise
		join exercises on exercises.id = session_exercise.exercise_id
		left join exercise_translations as exercise_translation
			on exercise_translation.exercise_id = exercises.id and exercise_translation.locale = ?
		left join machines on machines.id = exercises.machine_id
		left join machine_translations as machine_translation
			on machine_translation.machine_id = machines.id and machine_translation.locale = ?
		left join session_sets as logged
			on logged.session_exercise_id = session_exercise.id and logged.user_id = ?
		left join session_exercise_notes as noted
			on noted.session_exercise_id = session_exercise.id and noted.user_id = ?
		where session_exercise.session_id in (select session_id from session_participants where user_id = ?)
			and (logged.id is not null or noted.note is not null)
		order by session_exercise.session_id, session_exercise.position, logged.set_number`,
		locale, locale, userID, userID, userID)
	if err != nil {
		return nil, err
	}

	exercisesBySession := groupExportedLog(rows)
	for index := range sessions {
		sessions[index].Exercises = exercisesBySession[sessions[index].ID]
		if sessions[index].Exercises == nil {
			sessions[index].Exercises = []ExportedSessionExercise{}
		}
	}

	return sessions, nil
}

// groupExportedLog expects the rows of an exercise next to each other.
func groupExportedLog(rows []exportedLogRow) map[uuid.UUID][]ExportedSessionExercise {
	exercisesBySession := map[uuid.UUID][]ExportedSessionExercise{}
	var previousID uuid.UUID
	for _, row := range rows {
		exercises := exercisesBySession[row.SessionID]
		if row.SessionExerciseID != previousID {
			exercises = append(exercises, ExportedSessionExercise{
				Name: row.ExerciseName, Machine: row.MachineName, Sets: []ExportedSet{}, Note: row.Note,
			})
			previousID = row.SessionExerciseID
		}
		if row.SetNumber != nil {
			exercise := &exercises[len(exercises)-1]
			exercise.Sets = append(exercise.Sets, ExportedSet{
				SetNumber: *row.SetNumber, WeightKg: *row.WeightKg, Reps: *row.Reps, LoggedAt: *row.LoggedAt,
			})
		}
		exercisesBySession[row.SessionID] = exercises
	}

	return exercisesBySession
}

// selectExported is db.Select with an empty list instead of none, so the
// file says [] rather than null.
func selectExported[Row any](ctx context.Context, query string, bindings ...any) ([]Row, error) {
	rows, err := db.Select[Row](ctx, query, bindings...)
	if rows == nil {
		rows = []Row{}
	}

	return rows, err
}

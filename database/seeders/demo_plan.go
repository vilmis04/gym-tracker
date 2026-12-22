package seeders

import (
	"fmt"
	"slices"
	"time"

	"app/models"
)

// What the demo lifters did (the demo seeder writes it). Everything follows
// from the week's number, nothing is random or depends on today, so the
// numbers are the same on every machine: the shared metrics test compares
// them with tests/fixtures/metrics/demo-progress.csv. After changing the
// plan, write that file again (tests/README.md).

type demoLifter string

const (
	// demoMantas trains three times a week and is the one to sign in as.
	demoMantas demoLifter = "Mantas Kazlauskas"
	// demoEgle trains with Mantas on Mondays and alone on Thursdays.
	demoEgle demoLifter = "Eglė Petrauskaitė"
	// demoTomas trains once a week, every other time with Mantas.
	demoTomas demoLifter = "Tomas Stankevičius"
)

var demoLifters = []demoLifter{demoMantas, demoEgle, demoTomas}

var demoEmails = map[demoLifter]string{
	demoMantas: "demo@example.com",
	demoEgle:   "demo-egle@example.com",
	demoTomas:  "demo-tomas@example.com",
}

type demoSession struct {
	// key names the session within the demo data; its ids derive from it.
	key       string
	owner     demoLifter
	guests    []demoGuest
	startsAt  time.Time
	duration  time.Duration
	status    models.SessionStatus
	exercises []demoExercise
}

type demoGuest struct {
	lifter demoLifter
	status models.InviteStatus
}

type demoExercise struct {
	key  string
	logs []demoLog
}

type demoLog struct {
	lifter demoLifter
	sets   []demoSet
	note   string
}

type demoSet struct {
	weightHundredths int
	reps             int
}

const (
	demoWeekCount = 26
	demoLocation  = "Old Town Gym"
	// Short enough that two lifters' sets fit in the shortest session.
	demoTimeBetweenSets = 100 * time.Second

	demoCancelledWeek = 10
	demoLeftWeek      = 21
	demoLastWeek      = demoWeekCount - 1
)

// demoSlot is a weekly training time.
type demoSlot struct {
	name string
	// day counts from Monday (0); hour is UTC.
	day, hour int
	// lifters who come in a week: the first one there owns the session.
	lifters   func(week int) []demoLifter
	exercises []string
}

var demoSlots = []demoSlot{
	{
		name: "monday", day: 0, hour: 16,
		lifters:   func(int) []demoLifter { return []demoLifter{demoMantas, demoEgle} },
		exercises: []string{"back_squat", "barbell_bench_press", "cable_seated_row", "lateral_raise"},
	},
	{
		name: "wednesday", day: 2, hour: 15,
		lifters:   func(int) []demoLifter { return []demoLifter{demoMantas} },
		exercises: []string{"deadlift", "overhead_press", "pull_up", "triceps_pushdown"},
	},
	{
		name: "thursday", day: 3, hour: 17,
		lifters:   func(int) []demoLifter { return []demoLifter{demoEgle} },
		exercises: []string{"hip_thrust", "lat_pulldown", "push_up", "leg_press"},
	},
	{
		name: "friday", day: 4, hour: 16,
		lifters: func(week int) []demoLifter {
			if week%2 == 1 {
				return []demoLifter{demoMantas, demoTomas}
			}
			return []demoLifter{demoMantas}
		},
		exercises: []string{"leg_press", "barbell_bench_press", "lat_pulldown", "dumbbell_curl"},
	},
	{
		name: "saturday", day: 5, hour: 9,
		lifters: func(week int) []demoLifter {
			if week%2 == 0 {
				return []demoLifter{demoTomas}
			}
			return nil
		},
		exercises: []string{"back_squat", "barbell_bench_press", "pull_up", "dumbbell_curl"},
	},
}

// demoWeeksAway are the weeks a lifter doesn't train: gaps in the charts.
var demoWeeksAway = map[demoLifter][]int{
	demoMantas: {14, 15},
	demoEgle:   {8},
	demoTomas:  {4, 19},
}

// demoLift is how a lifter trains an exercise: weightKg grows by a step
// every few weeks, and between steps the reps do.
type demoLift struct {
	// startHundredths is the first week's weight; 0 is bodyweight.
	startHundredths int
	stepHundredths  int
	weeksPerStep    int
	setCount        int
	reps            int
	// hasBackOffSet ends with a lighter set of more reps.
	hasBackOffSet bool
	// addedWeightFromWeek is when a bodyweight exercise gets added weight on
	// all but the last set (0 = never).
	addedWeightFromWeek int
}

// Between them: weighted and bodyweight exercises, one that turns from
// bodyweight into weighted, sets of over 12 reps (no estimated 1RM) and
// quarter-kilo steps.
var demoLifts = map[demoLifter]map[string]demoLift{
	demoMantas: {
		"back_squat":          {startHundredths: 80_00, stepHundredths: 2_50, weeksPerStep: 2, setCount: 4, reps: 6, hasBackOffSet: true},
		"barbell_bench_press": {startHundredths: 60_00, stepHundredths: 2_50, weeksPerStep: 3, setCount: 4, reps: 6},
		"cable_seated_row":    {startHundredths: 50_00, stepHundredths: 5_00, weeksPerStep: 5, setCount: 3, reps: 8},
		"lateral_raise":       {startHundredths: 8_00, stepHundredths: 1_00, weeksPerStep: 6, setCount: 3, reps: 13},
		"deadlift":            {startHundredths: 100_00, stepHundredths: 5_00, weeksPerStep: 3, setCount: 3, reps: 4},
		"overhead_press":      {startHundredths: 40_00, stepHundredths: 1_25, weeksPerStep: 3, setCount: 3, reps: 6},
		"pull_up":             {stepHundredths: 2_50, weeksPerStep: 3, setCount: 4, reps: 6, addedWeightFromWeek: 17},
		"triceps_pushdown":    {startHundredths: 20_00, stepHundredths: 2_50, weeksPerStep: 4, setCount: 3, reps: 10},
		"leg_press":           {startHundredths: 140_00, stepHundredths: 10_00, weeksPerStep: 3, setCount: 3, reps: 10},
		"lat_pulldown":        {startHundredths: 55_00, stepHundredths: 5_00, weeksPerStep: 6, setCount: 3, reps: 8},
		"dumbbell_curl":       {startHundredths: 12_00, stepHundredths: 1_00, weeksPerStep: 5, setCount: 3, reps: 8},
	},
	demoEgle: {
		"back_squat":          {startHundredths: 40_00, stepHundredths: 2_50, weeksPerStep: 3, setCount: 4, reps: 8},
		"barbell_bench_press": {startHundredths: 25_00, stepHundredths: 1_25, weeksPerStep: 4, setCount: 3, reps: 8},
		"cable_seated_row":    {startHundredths: 30_00, stepHundredths: 2_50, weeksPerStep: 5, setCount: 3, reps: 8},
		"lateral_raise":       {startHundredths: 4_00, stepHundredths: 50, weeksPerStep: 6, setCount: 3, reps: 12},
		"hip_thrust":          {startHundredths: 50_00, stepHundredths: 5_00, weeksPerStep: 3, setCount: 4, reps: 8, hasBackOffSet: true},
		"lat_pulldown":        {startHundredths: 30_00, stepHundredths: 2_50, weeksPerStep: 4, setCount: 3, reps: 9},
		"push_up":             {setCount: 3, reps: 8},
		"leg_press":           {startHundredths: 80_00, stepHundredths: 5_00, weeksPerStep: 3, setCount: 3, reps: 10},
	},
	demoTomas: {
		"back_squat":          {startHundredths: 60_00, stepHundredths: 5_00, weeksPerStep: 6, setCount: 3, reps: 5},
		"barbell_bench_press": {startHundredths: 50_00, stepHundredths: 2_50, weeksPerStep: 5, setCount: 3, reps: 6},
		"pull_up":             {setCount: 3, reps: 4},
		"lat_pulldown":        {startHundredths: 45_00, stepHundredths: 2_50, weeksPerStep: 5, setCount: 3, reps: 8},
		"dumbbell_curl":       {startHundredths: 10_00, stepHundredths: 1_00, weeksPerStep: 7, setCount: 3, reps: 9},
	},
}

// planDemoSessions is demoWeekCount weeks of training ending with the week
// before thisMonday, and a session planned for next Monday.
func planDemoSessions(thisMonday time.Time) []demoSession {
	var sessions []demoSession
	for week := range demoWeekCount {
		monday := thisMonday.AddDate(0, 0, 7*(week-demoWeekCount))
		for _, slot := range demoSlots {
			lifters := slices.DeleteFunc(slot.lifters(week), func(lifter demoLifter) bool {
				return slices.Contains(demoWeeksAway[lifter], week)
			})
			if len(lifters) > 0 {
				sessions = append(sessions, planDemoSession(week, monday, slot, lifters))
			}
		}
	}

	return append(sessions, demoSession{
		key:   "planned",
		owner: demoMantas,
		guests: []demoGuest{
			{lifter: demoEgle, status: models.InviteAccepted},
			{lifter: demoTomas, status: models.InviteInvited},
		},
		startsAt: thisMonday.AddDate(0, 0, 7).Add(16 * time.Hour),
		status:   models.SessionPlanned,
	})
}

func planDemoSession(week int, monday time.Time, slot demoSlot, lifters []demoLifter) demoSession {
	session := demoSession{
		key:      fmt.Sprintf("%02d %s", week, slot.name),
		owner:    lifters[0],
		startsAt: monday.AddDate(0, 0, slot.day).Add(time.Duration(slot.hour)*time.Hour + time.Duration(week%4)*10*time.Minute),
		duration: time.Duration(52+week*7%23) * time.Minute,
		status:   models.SessionCompleted,
	}
	for _, guest := range lifters[1:] {
		session.guests = append(session.guests, demoGuest{lifter: guest, status: models.InviteAccepted})
	}
	for index, exerciseKey := range slot.exercises {
		exercise := demoExercise{key: exerciseKey}
		for _, lifter := range lifters {
			lift, isTrained := demoLifts[lifter][exerciseKey]
			if !isTrained {
				continue
			}
			log := demoLog{lifter: lifter, sets: lift.planSets(week, countWeeksAwayBefore(lifter, week))}
			if index == 0 && week%6 == 2 {
				log.note = "Felt strong, add weight next time"
			}
			exercise.logs = append(exercise.logs, log)
		}
		session.exercises = append(session.exercises, exercise)
	}

	return addDemoException(session, week, slot.name)
}

// addDemoException makes the sessions that progress must treat specially:
// a cancelled one with a mistyped set that would be a record, one Tomas left
// after logging, and one he never answered the invitation to.
func addDemoException(session demoSession, week int, slotName string) demoSession {
	switch {
	case week == demoCancelledWeek && slotName == "wednesday":
		session.status = models.SessionCancelled
		session.exercises = []demoExercise{{
			key:  "deadlift",
			logs: []demoLog{{lifter: demoMantas, sets: []demoSet{{weightHundredths: 1150_00, reps: 5}}}},
		}}
	case week == demoLeftWeek && slotName == "friday":
		for index := range session.guests {
			session.guests[index].status = models.InviteLeft
		}
	case week == demoLastWeek && slotName == "monday":
		session.guests = append(session.guests, demoGuest{lifter: demoTomas, status: models.InviteInvited})
	}

	return session
}

func countWeeksAwayBefore(lifter demoLifter, week int) int {
	count := 0
	for _, weekAway := range demoWeeksAway[lifter] {
		if weekAway < week {
			count++
		}
	}

	return count
}

// planSets is what the lifter does in a week. Weeks away set the weight
// back, every eighth week is a lighter one, and the last sets get harder.
func (lift demoLift) planSets(week, weeksAway int) []demoSet {
	trainedWeeks := week - weeksAway
	if lift.startHundredths == 0 {
		return lift.planBodyweightSets(week, trainedWeeks)
	}

	weight := lift.startHundredths + trainedWeeks/lift.weeksPerStep*lift.stepHundredths
	reps := lift.reps + trainedWeeks%lift.weeksPerStep
	setCount := lift.setCount
	if week%8 == 7 {
		lighter := weight * 85 / 100
		weight = lighter - lighter%lift.stepHundredths
		reps = lift.reps
		setCount--
	}

	sets := make([]demoSet, 0, setCount)
	for index := range setCount {
		set := demoSet{weightHundredths: weight, reps: reps}
		isLast := index == setCount-1
		switch {
		case isLast && lift.hasBackOffSet:
			set = demoSet{weightHundredths: weight - 4*lift.stepHundredths, reps: reps + 4}
		case isLast:
			set.reps -= 1 + week%3
		}
		sets = append(sets, set)
	}

	return sets
}

func (lift demoLift) planBodyweightSets(week, trainedWeeks int) []demoSet {
	hasAddedWeight := lift.addedWeightFromWeek > 0 && week >= lift.addedWeightFromWeek
	reps := lift.reps + trainedWeeks/3 - week%2
	if hasAddedWeight {
		reps = lift.reps
	}

	sets := make([]demoSet, 0, lift.setCount)
	for index := range lift.setCount {
		set := demoSet{reps: max(1, reps-index)}
		if hasAddedWeight && index < lift.setCount-1 {
			set.weightHundredths = lift.stepHundredths * (1 + (week-lift.addedWeightFromWeek)/lift.weeksPerStep)
		}
		sets = append(sets, set)
	}

	return sets
}

package migrations

import "context"

// The estimated one-rep max of the metrics library (E09-T01, built early for
// E08-T08's personal records), so SQL and resources/js/lib/metrics compute
// it the same way (tests/fixtures/metrics/personal-records.json): Epley,
// w × (1 + reps / 30), only for 1..12 reps (null above), w itself for one
// rep. Rounded to the hundredth of a kilogram, as weights are stored, so a
// set repeated gives the same value and doesn't beat itself.
func addEstimatedOneRepMax(ctx context.Context) error {
	return execAll(ctx, []string{estimatedOneRepMaxFunction})
}

const estimatedOneRepMaxFunction = `create or replace function estimated_one_rep_max(weight_kg numeric, reps integer) returns numeric
	language sql
	immutable
	parallel safe
	as $$
		select case
			when reps = 1 then round(weight_kg, 2)
			when reps between 2 and 12 then round(weight_kg * (30 + reps) / 30, 2)
		end
	$$`

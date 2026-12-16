package models

import "uuid"

type TagCategory string

const (
	TagMuscleGroup TagCategory = "muscle_group"
	TagMovement    TagCategory = "movement"
	TagEquipment   TagCategory = "equipment"
)

// Tag is seeded only: users attach existing tags but don't create new ones.
type Tag struct {
	ID       uuid.UUID   `json:"id"`
	Slug     string      `json:"slug"`
	LabelEn  string      `json:"labelEn"`
	LabelLt  string      `json:"labelLt"`
	Category TagCategory `json:"category"`
}

// TagSource says whether a tag was suggested by auto-tagging or chosen by a
// person (seeded tags count as chosen)...
type TagSource string

const (
	TagSourceAuto   TagSource = "auto"
	TagSourceManual TagSource = "manual"
)

func (source TagSource) IsValid() bool {
	return source == TagSourceAuto || source == TagSourceManual
}

// ExerciseTag is one of an exercise's tags with its exercise_tags row.
type ExerciseTag struct {
	Tag
	Join ExerciseTagging `json:"join" model:"join"`
}

type ExerciseTagging struct {
	Source TagSource `json:"source"`
}

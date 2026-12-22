// Package result is the JSON contract of the endpoints the frontend calls
// with fetch: {"ok": true, "data": …} or {"ok": false, "error": CODE}. A
// failure carries a code the UI translates, never a message...
package result

import (
	"net/http"

	"go.laravel.com/web"
)

type Code string

const (
	Unauthorized    Code = "UNAUTHORIZED"
	Forbidden       Code = "FORBIDDEN"
	NotFound        Code = "NOT_FOUND"
	Validation      Code = "VALIDATION"
	Conflict        Code = "CONFLICT"
	Locked          Code = "LOCKED"
	TooManyRequests Code = "TOO_MANY_REQUESTS"
	Unknown         Code = "UNKNOWN"
)

var statuses = map[Code]int{
	Unauthorized:    http.StatusUnauthorized,
	Forbidden:       http.StatusForbidden,
	NotFound:        http.StatusNotFound,
	Validation:      http.StatusUnprocessableEntity,
	Conflict:        http.StatusConflict,
	Locked:          http.StatusLocked,
	TooManyRequests: http.StatusTooManyRequests,
	Unknown:         http.StatusInternalServerError,
}

func OK(data any) *web.Response {
	return web.JSON(map[string]any{"ok": true, "data": data})
}

func Fail(code Code) *web.Response {
	return web.JSON(map[string]any{"ok": false, "error": code}).WithStatus(statuses[code])
}

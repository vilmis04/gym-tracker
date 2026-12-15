// Package messages embeds the UI message catalogs that the frontend also
// bundles, so the server can translate page titles and link previews...
package messages

import (
	"embed"
	"encoding/json"
	"fmt"
	"strings"
)

//go:embed *.json
var files embed.FS

var catalogs = map[string]map[string]any{}

func init() {
	for _, locale := range []string{"lt", "en"} {
		data, err := files.ReadFile(locale + ".json")
		if err != nil {
			panic(err)
		}

		catalog := map[string]any{}
		if err := json.Unmarshal(data, &catalog); err != nil {
			panic(fmt.Sprintf("messages: %s.json: %v", locale, err))
		}
		catalogs[locale] = catalog
	}
}

// Get returns the message at a dotted key such as "nav.home", or the key
// itself when the catalog has no such text...
func Get(locale, key string) string {
	var value any = catalogs[locale]
	for part := range strings.SplitSeq(key, ".") {
		group, ok := value.(map[string]any)
		if !ok {
			return key
		}
		value = group[part]
	}

	text, ok := value.(string)
	if !ok {
		return key
	}

	return text
}

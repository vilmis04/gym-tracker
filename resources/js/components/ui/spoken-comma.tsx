/**
 * A comma only screen readers get, between the parts of a link or option
 * that looks like a small table: "Lat pulldown, Lat pulldown machine". It
 * goes right after a part's text, inside the same inline box. `sr-only`
 * won't do: it is a box of its own, so browsers put a space before it
 * ("Lat pulldown , Lat…").
 */
export function SpokenComma() {
  return <span className="text-[0px]">{", "}</span>;
}

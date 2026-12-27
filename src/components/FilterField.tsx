// A text filter over a list the page holds: the kit's filter row (form.controls.filters, base.css) with one labelled
// search field. It says what is typed on every keystroke and never posts: the page narrows its list by it, and keeps
// it in the address or not as it likes (a filter belongs there: lib/addressfilter). From an app's and the device
// shelf's filter rows; the app language's registry names it "Filter" (src/registry).
//
//   <FilterField label="Find a place" value={q} onChange={setQ} placeholder="Reno" />
export function FilterField({ label, value, onChange, placeholder, id }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  id?: string;
}) {
  return (
    <form className="controls filters" role="search" onSubmit={(e) => e.preventDefault()}>
      <label>{label} <input type="search" id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /></label>
    </form>
  );
}

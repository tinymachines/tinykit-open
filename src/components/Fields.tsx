// Plain labelled controls: a segmented control that is not kept in the address (components/Window is the one that
// is), a labelled number held to its range, a labelled checkbox. The kit's .ctl and .seg, large targets, the kiosk's
// type; an app's own state.
//
//   <Seg label="Sides" options={[{ id: "6", label: "d6" }, { id: "20", label: "d20" }]} value={sides} onChange={setSides} />
//   <NumberField id="n" label="How many" value={n} min={1} max={12} onChange={setN} />
//   <Check id="dup" label="Allow repeats" checked={rep} onChange={setRep} />

export function Seg<T extends string>({ label, options, value, onChange, hideLabel = false }: {
  label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void;
  /** the group keeps its name for a screen reader, without the word on screen */
  hideLabel?: boolean;
}) {
  return (
    <div className="ctl" data-k="seg">
      {hideLabel ? null : <span>{label}</span>}
      <div className="seg" role="group" aria-label={label}>
        {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.label}</button>)}
      </div>
    </div>
  );
}

export function NumberField({ label, value, min, max, onChange, id, step = 1 }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; id: string; step?: number }) {
  return (
    <label className="ctl tc-field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} type="number" inputMode="numeric" min={min} max={max} step={step} value={value}
        onChange={(e) => { const v = Number(e.target.value); onChange(Number.isNaN(v) || e.target.value === "" ? min : Math.max(min, Math.min(max, v))); }} />
    </label>
  );
}

export function Check({ label, checked, onChange, id }: { label: string; checked: boolean; onChange: (v: boolean) => void; id: string }) {
  return (
    <label className="ctl tc-check" htmlFor={id}>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

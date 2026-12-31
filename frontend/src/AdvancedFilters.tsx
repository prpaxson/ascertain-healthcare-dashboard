import { SlidersHorizontal } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { bloodTypes } from "./api";

export type AdvancedValues = {
  blood_type: string;
  clinician: string;
  visit_from: string;
  visit_to: string;
};

export const emptyFilters: AdvancedValues = {
  blood_type: "",
  clinician: "",
  visit_from: "",
  visit_to: "",
};

export function AdvancedFilters({
  values,
  onApply,
  clinicians = [],
}: {
  values: AdvancedValues;
  clinicians?: string[];
  onApply: (values: AdvancedValues) => void;
}) {
  const [error, setError] = useState("");
  const count = Object.values(values).filter(Boolean).length;
  const [open, setOpen] = useState(count > 0);
  const controls = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = {
      blood_type: String(form.get("blood_type") ?? ""),
      clinician: String(form.get("clinician") ?? ""),
      visit_from: String(form.get("visit_from") ?? ""),
      visit_to: String(form.get("visit_to") ?? ""),
    };
    if (next.visit_from && next.visit_to && next.visit_from > next.visit_to) {
      setError("Start date must come before or match the end date.");
      return;
    }
    setError("");
    onApply(next);
  }

  return (
    <>
      <button
        type="button"
        className="button filters-toggle"
        aria-expanded={open}
        aria-controls={controls}
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal size={16} aria-hidden="true" /> Filters
        {count ? ` (${count})` : ""}
      </button>
      <form
        id={controls}
        className="advanced-filters"
        hidden={!open}
        onSubmit={submit}
        key={JSON.stringify(values)}
        onChange={() => setError("")}
      >
        <label className="field">
          Blood type
          <select name="blood_type" defaultValue={values.blood_type}>
            <option value="">Any blood type</option>
            {bloodTypes.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Primary care clinician
          <select name="clinician" defaultValue={values.clinician}>
            <option value="">Any clinician</option>
            {values.clinician && !clinicians.includes(values.clinician) && (
              <option>{values.clinician}</option>
            )}
            {clinicians.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Last visit from
          <input
            name="visit_from"
            type="date"
            defaultValue={values.visit_from}
          />
        </label>
        <label className="field">
          Last visit through
          <input
            name="visit_to"
            type="date"
            defaultValue={values.visit_to}
            aria-invalid={!!error}
            aria-describedby={error ? "visit-filter-error" : undefined}
          />
        </label>
        {error && (
          <p id="visit-filter-error" className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="filter-actions">
          {count > 0 && (
            <button
              type="button"
              className="button"
              onClick={() => {
                setError("");
                onApply(emptyFilters);
              }}
            >
              Reset filters
            </button>
          )}
          <button className="button primary">Apply filters</button>
        </div>
      </form>
    </>
  );
}

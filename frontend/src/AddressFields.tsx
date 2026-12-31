import { useState } from "react";
import type { PostalAddress } from "./api";

const samples: PostalAddress[] = [
  {
    line1: "120 Juniper Way",
    line2: "",
    city: "Example City",
    region: "CA",
    postal_code: "90000",
    country: "United States",
  },
  {
    line1: "42 Juniper Way",
    line2: "",
    city: "Example City",
    region: "CA",
    postal_code: "90000",
    country: "United States",
  },
  {
    line1: "85 Willow Lane",
    line2: "",
    city: "Example City",
    region: "CA",
    postal_code: "90000",
    country: "United States",
  },
];

const empty = {
  line1: "",
  line2: "",
  city: "",
  region: "",
  postal_code: "",
  country: "",
};

const secondaryFields = [
  ["line2", "Address line 2 (optional)"],
  ["city", "City (optional)"],
  ["region", "State or province (optional)"],
  ["postal_code", "Postal code (optional)"],
  ["country", "Country (optional)"],
] as const;

export function AddressFields({
  initial,
  legacy,
  error,
  disabled,
}: {
  initial: PostalAddress | null;
  legacy: string;
  error?: string;
  disabled: boolean;
}) {
  const [draft, setDraft] = useState(initial ?? { ...empty, line1: legacy });
  const [showSuggestions, setShowSuggestions] = useState(false);
  const search = draft.line1.trim().toLowerCase();
  const matches =
    showSuggestions && search.length >= 2
      ? samples.filter(
          (sample) =>
            sample.line1.toLowerCase().includes(search) &&
            sample.line1.toLowerCase() !== search,
        )
      : [];
  return (
    <fieldset disabled={disabled}>
      <legend>Address</legend>
      <div className="form-grid">
        <div className="full">
          <label className="field">
            Address line 1
            <input
              name="address"
              value={draft.line1}
              required
              maxLength={300}
              autoComplete="off"
              aria-invalid={!!error}
              aria-describedby={error ? "postal-error" : undefined}
              onChange={(event) => {
                setDraft({ ...draft, line1: event.target.value });
                setShowSuggestions(true);
              }}
            />
            {error && (
              <span id="postal-error" className="field-error">
                {error}
              </span>
            )}
          </label>
          {matches.length > 0 && (
            <ul
              className="address-options"
              aria-label="Sample address suggestions"
            >
              {matches.map((sample) => (
                <li key={sample.line1}>
                  <button
                    type="button"
                    className="button"
                    onClick={() => {
                      setDraft(sample);
                      setShowSuggestions(false);
                    }}
                  >
                    {sample.line1}, {sample.city}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {secondaryFields.map(([name, label]) => (
          <label
            className={"field" + (name === "line2" ? " full" : "")}
            key={name}
          >
            {label}
            <input
              name={name}
              value={draft[name]}
              maxLength={100}
              autoComplete="off"
              onChange={(event) =>
                setDraft({ ...draft, [name]: event.target.value })
              }
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

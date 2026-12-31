import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ApiError,
  bloodTypes,
  keys,
  request,
  statuses,
  type Patient,
  type PatientInput,
  type Status,
} from "./api";
import { BackLink, ErrorState, Loading, NotFound } from "./ui";
import { AddressFields } from "./AddressFields";

const empty: PatientInput = {
  first_name: "",
  middle_name: null,
  postal_address: null,
  last_name: "",
  date_of_birth: "",
  email: "",
  phone: "",
  address: "",
  last_visit: null,
  preferred_name: null,
  primary_care_clinician: null,
  next_appointment: null,
  blood_type: "Unknown",
  status: "active",
  conditions: [],
  allergies: [],
};

function localToday() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((value) => String(value).padStart(2, "0"))
    .join("-");
}

export function ChartForm() {
  const { id } = useParams();
  return id ? (
    /^[1-9]\d*$/.test(id) ? (
      <EditChart key={id} id={id} />
    ) : (
      <NotFound patient />
    )
  ) : (
    <PatientForm />
  );
}

function EditChart({ id }: { id: string }) {
  const chart = useQuery({
    queryKey: keys.chart(id),
    queryFn: ({ signal }) => request<Patient>("/patients/" + id, { signal }),
  });
  if (chart.error instanceof ApiError && chart.error.status === 404)
    return <NotFound patient />;
  if (chart.error && !chart.data)
    return (
      <ErrorState error={chart.error} retry={() => void chart.refetch()} />
    );
  if (!chart.data) return <Loading label="Loading the patient form" />;
  return <PatientForm patient={chart.data} />;
}

function PatientForm({ patient }: { patient?: Patient }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const initial = patient ?? empty;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const mutation = useMutation({
    mutationFn: (body: PatientInput) =>
      request<Patient>(patient ? "/patients/" + patient.id : "/patients", {
        method: patient ? "PUT" : "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: (saved) => {
      client.setQueryData(keys.chart(String(saved.id)), saved);
      void client.invalidateQueries({ queryKey: keys.list });
      void client.invalidateQueries({
        queryKey: keys.summary(String(saved.id)),
      });
      navigate("/patients/" + saved.id, {
        replace: true,
        state: {
          ...location.state,
          saved: patient ? "Patient updated." : "Patient created.",
        },
      });
    },
    onError: (error) => {
      if (error instanceof ApiError && Array.isArray(error.detail)) {
        const fields: Record<string, string> = {};
        for (const issue of error.detail)
          fields[issue.loc[1] ?? "form"] ??= issue.msg.replace(
            /^Value error, /,
            "",
          );
        setErrors(fields);
      }
    },
  });

  // The form keeps unsaved values in the DOM so request failures preserve input.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending) return;
    mutation.reset();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const list = (name: string) =>
      text(name)
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    const data: PatientInput = {
      first_name: text("first_name"),
      middle_name: text("middle_name") || null,
      last_name: text("last_name"),
      date_of_birth: text("date_of_birth"),
      email: text("email"),
      phone: text("phone"),
      address: text("address"),
      postal_address: {
        line1: text("address"),
        line2: text("line2"),
        city: text("city"),
        region: text("region"),
        postal_code: text("postal_code"),
        country: text("country"),
      },
      last_visit: text("last_visit") || null,
      preferred_name: text("preferred_name") || null,
      primary_care_clinician: text("primary_care_clinician") || null,
      next_appointment: text("next_appointment") || null,
      status: text("status") as Status,
      blood_type: text("blood_type") as PatientInput["blood_type"],
      conditions: list("conditions"),
      allergies: list("allergies"),
    };
    const next: Record<string, string> = {};
    for (const key of ["first_name", "last_name", "address"] as const) {
      if (!data[key]) next[key] = "Enter a value for this field.";
    }
    if (data.date_of_birth > localToday())
      next.date_of_birth = "Date of birth must be today or earlier.";
    if (
      data.last_visit &&
      (data.last_visit < data.date_of_birth || data.last_visit > localToday())
    ) {
      next.last_visit = "Enter a visit date between birth and today.";
    }
    if (data.next_appointment && data.next_appointment < data.date_of_birth)
      next.next_appointment =
        "Enter an appointment date on or after the date of birth.";
    for (const key of ["allergies", "conditions"] as const) {
      if (data[key].length > 30 || data[key].some((item) => item.length > 100))
        next[key] = "Enter up to 30 items of 100 characters each.";
    }
    setErrors(next);
    if (!Object.keys(next).length) mutation.mutate(data);
    else
      event.currentTarget
        .querySelector<HTMLElement>(`[name="${Object.keys(next)[0]}"]`)
        ?.focus();
  }

  function field(
    name: Exclude<
      keyof PatientInput,
      "allergies" | "conditions" | "blood_type" | "status" | "postal_address"
    >,
    label: string,
    options: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) {
    return (
      <label className="field">
        {label}
        <input
          name={name}
          defaultValue={initial[name] ?? ""}
          required
          aria-invalid={!!errors[name]}
          aria-describedby={errors[name] ? name + "-error" : undefined}
          {...options}
        />
        {errors[name] && (
          <span id={name + "-error"} className="field-error">
            {errors[name]}
          </span>
        )}
      </label>
    );
  }

  const cancel = patient ? "/patients/" + patient.id : "/patients";
  return (
    <div className="page form-page">
      {patient ? (
        <Link className="back-link" to={cancel} state={location.state}>
          ← Back to patient chart
        </Link>
      ) : (
        <BackLink />
      )}
      <header className="page-heading">
        <h1>{patient ? "Edit patient" : "New patient"}</h1>
        <p>
          Enter the patient’s contact and clinical information. Optional fields
          are marked.
        </p>
      </header>
      <form className="panel patient-form" onSubmit={submit}>
        <fieldset disabled={mutation.isPending}>
          <legend>Personal information</legend>
          <div className="form-grid">
            {field("first_name", "First name", {
              maxLength: 100,
              autoComplete: "off",
            })}
            {field("middle_name", "Middle name (optional)", {
              maxLength: 100,
              required: false,
            })}
            {field("last_name", "Last name", {
              maxLength: 100,
              autoComplete: "off",
            })}
            {field("preferred_name", "Preferred name (optional)", {
              maxLength: 100,
              required: false,
            })}
            {field("date_of_birth", "Date of birth", {
              type: "date",
              max: localToday(),
            })}
            {field("last_visit", "Last visit (optional)", {
              type: "date",
              max: localToday(),
              required: false,
            })}
            {field("email", "Email", {
              type: "email",
              maxLength: 254,
              autoComplete: "off",
            })}
            {field("phone", "Phone", {
              type: "tel",
              maxLength: 32,
              minLength: 7,
              pattern: "[0-9+\\(\\). xX#\\-]+",
              title: "Use digits and standard phone punctuation.",
              autoComplete: "off",
            })}
          </div>
        </fieldset>
        <AddressFields
          initial={initial.postal_address}
          legacy={initial.address}
          error={errors.address || errors.postal_address}
          disabled={mutation.isPending}
        />
        <fieldset disabled={mutation.isPending}>
          <legend>Clinical information</legend>
          <div className="form-grid">
            <label className="field">
              Blood type
              <select name="blood_type" defaultValue={initial.blood_type}>
                {bloodTypes.map((blood) => (
                  <option key={blood}>{blood}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Status
              <select name="status" defaultValue={initial.status}>
                {Object.entries(statuses).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {(["conditions", "allergies"] as const).map((name) => (
              <label className="field" key={name}>
                {name === "conditions"
                  ? "Conditions (optional)"
                  : "Allergies (optional)"}
                <input
                  name={name}
                  defaultValue={initial[name].join(", ")}
                  placeholder="Separate items with commas"
                  aria-invalid={!!errors[name]}
                  aria-describedby={errors[name] ? name + "-error" : undefined}
                />
                {errors[name] && (
                  <span id={name + "-error"} className="field-error">
                    {errors[name]}
                  </span>
                )}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset disabled={mutation.isPending}>
          <legend>Scheduling</legend>
          <div className="form-grid">
            {field("next_appointment", "Next appointment (optional)", {
              type: "date",
              required: false,
            })}
            {field(
              "primary_care_clinician",
              "Primary care clinician (optional)",
              { maxLength: 100, required: false },
            )}
          </div>
        </fieldset>
        {errors.form && <ErrorState error={new Error(errors.form)} />}
        {Object.keys(errors).some((key) => key !== "form") && (
          <ErrorState error={new Error("Check the highlighted fields.")} />
        )}
        {mutation.error &&
          !(
            mutation.error instanceof ApiError &&
            Array.isArray(mutation.error.detail)
          ) && <ErrorState error={mutation.error} />}
        <div className="form-actions">
          <Link className="button" to={cancel} state={location.state}>
            Cancel
          </Link>
          <button className="button primary" disabled={mutation.isPending}>
            <Save size={17} />
            {mutation.isPending ? "Saving…" : "Save patient"}
          </button>
        </div>
      </form>
    </div>
  );
}

-- Baseline SQL is part of Alembic revision 0001. Change the schema through a new revision.
CREATE TABLE IF NOT EXISTS patients (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    first_name text NOT NULL, last_name text NOT NULL,
    date_of_birth date NOT NULL, email text NOT NULL, phone text NOT NULL,
    address text NOT NULL, blood_type text NOT NULL,
    status text NOT NULL CHECK (status IN ('active', 'follow_up', 'inactive')),
    allergies text[] NOT NULL, conditions text[] NOT NULL, last_visit date
);

CREATE TABLE IF NOT EXISTS notes (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    patient_id bigint NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    "timestamp" timestamptz NOT NULL,
    content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 4000)
);

CREATE INDEX IF NOT EXISTS patients_name_idx ON patients (lower(last_name), lower(first_name), id);
CREATE INDEX IF NOT EXISTS patients_visit_idx ON patients (last_visit DESC NULLS LAST, id);
CREATE INDEX IF NOT EXISTS notes_patient_time_idx ON notes (patient_id, "timestamp" DESC, id DESC);

CREATE TABLE IF NOT EXISTS demo_seed (version integer PRIMARY KEY);

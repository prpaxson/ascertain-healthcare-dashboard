from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta


@dataclass(frozen=True)
class PatientFixture:
    first_name: str
    last_name: str
    appointment_offset: int | None = None
    overrides: dict[str, object] = field(default_factory=dict)


PEOPLE = [
    PatientFixture("Amelia", "Bennett"),
    PatientFixture("Marcus", "Chen", overrides={"preferred_name": "Marc", "middle_name": "Wei"}),
    PatientFixture("Sofia", "Delgado", overrides={"middle_name": "Elena"}),
    PatientFixture("Eleanor", "Foster"),
    PatientFixture("Noah", "Grant"),
    PatientFixture("Priya", "Iyer"),
    PatientFixture("Jamal", "Jackson"),
    PatientFixture("Isabel", "Kim"),
    PatientFixture("Lucía", "Martínez"),
    PatientFixture("Rowan", "Mitchell"),
    PatientFixture("Samira", "Nasser"),
    PatientFixture("Oliver", "Nguyen"),
    PatientFixture("Maya", "Patel"),
    PatientFixture("Henry", "Reed"),
    PatientFixture("Avery", "Rivera"),
    PatientFixture("Kai", "Sato"),
    PatientFixture("Nina", "Shah"),
    PatientFixture("Miriam", "Sullivan"),
    PatientFixture("Liam", "Walker"),
    PatientFixture(
        "Robert\"); DROP TABLE patients;", "O'Neil;", appointment_offset=0,
        overrides={
            "preferred_name": "Bobby Tables",
            "date_of_birth": date(1989, 2, 15),
            "email": "bobby.tables@example.com",
            "phone": "415-555-0181",
            "address": "42 Juniper Way, Example City, CA 90000",
            "blood_type": "Unknown",
            "status": "active",
            "allergies": [],
            "conditions": [],
            "last_visit": None,
            "primary_care_clinician": "Dr. Hana Park",
        },
    ),
]
CONDITIONS = [["Hypertension"], ["Asthma"], ["Type 2 diabetes"], [], ["Migraine"], []]
ALLERGIES = [["Penicillin"], [], ["Latex"], [], [], ["Sulfonamides"]]


def seed(conn):
    """Create the sample registry once, leaving existing charts alone."""
    if conn.execute(
        "INSERT INTO demo_seed VALUES (1) ON CONFLICT DO NOTHING RETURNING version"
    ).fetchone() is None:
        return

    # Match the API connection's UTC date when running outside Docker.
    today = datetime.now(UTC).date()
    clinicians = ("Dr. Hana Park", "Dr. Devon Reed", "Dr. Mira Singh")
    for index, fixture in enumerate(PEOPLE):
        offset = fixture.appointment_offset
        if offset is None and index < 7:
            offset = index + 1
        visit = today - timedelta(days=5 + index * 4)
        fields = {
            "first_name": fixture.first_name,
            "middle_name": None,
            "last_name": fixture.last_name,
            "preferred_name": None,
            "date_of_birth": date(1957 + (index * 13 + 9) % 54, index % 12 + 1, index % 27 + 1),
            "email": f"patient{index + 1:02}@example.com",
            "phone": f"415-555-{100 + index:04}",
            "address": f"{120 + index * 7} Juniper Way, Example City, CA 90000",
            "blood_type": ["O+", "A+", "B+", "AB+", "O-", "A-"][index % 6],
            "status": {2: "follow_up", 4: "follow_up", 7: "inactive"}.get(index % 8, "active"),
            "allergies": ALLERGIES[index % 6],
            "conditions": CONDITIONS[index % 6],
            "last_visit": visit,
            "primary_care_clinician": clinicians[index % len(clinicians)] if index < 12 else None,
            "next_appointment": today + timedelta(days=offset) if offset is not None else None,
            **fixture.overrides,
        }
        patient = conn.execute(
            """INSERT INTO patients
               (first_name, middle_name, last_name, preferred_name, date_of_birth, email, phone, address,
                blood_type, status, allergies, conditions, last_visit, primary_care_clinician, next_appointment)
               SELECT %(first_name)s, %(middle_name)s, %(last_name)s, %(preferred_name)s, %(date_of_birth)s,
                      %(email)s, %(phone)s, %(address)s, %(blood_type)s, %(status)s, %(allergies)s,
                      %(conditions)s, %(last_visit)s, %(primary_care_clinician)s, %(next_appointment)s
               WHERE NOT EXISTS (SELECT 1 FROM patients WHERE email = %(email)s) RETURNING id""",
            fields,
        ).fetchone()
        if patient is not None and index < 6:
            for offset, content in [
                (36, "Reviewed the patient history and reconciled the chart at intake."),
                (0, [
                    "Reviewed home blood pressure readings. Patient brought their log to the visit.",
                    "Patient reported no new respiratory symptoms at the visit.",
                    "Patient brought their glucose log for review. Follow-up scheduling is pending.",
                    "Patient confirmed their contact information and reviewed their medical history.",
                    "Reviewed the headache diary. Patient requested a follow-up appointment.",
                    "Updated the chart with the information supplied at the appointment.",
                ][index]),
            ]:
                conn.execute(
                    'INSERT INTO notes (patient_id, "timestamp", content) VALUES (%s, %s, %s)',
                    (patient["id"], visit - timedelta(days=offset), content),
                )

        if patient is not None and index == 0:
            # This recovery predates the three latest notes so the summary can surface older evidence.
            conn.execute(
                """INSERT INTO notes
                   (patient_id, "timestamp", content, recovery_procedure, recovery_on, recovery_status, recovery_days)
                   VALUES (%s, %s, %s, %s, %s, %s, 42), (%s, %s, %s, NULL, NULL, NULL, NULL)""",
                (patient["id"], today - timedelta(days=45),
                 "Recovery status recorded for the left knee procedure. The chart follow-up remains open.",
                 "Left knee arthroscopy", today - timedelta(days=46), "recovering",
                 patient["id"], today - timedelta(days=2), "Confirmed the date of the next appointment."),
            )

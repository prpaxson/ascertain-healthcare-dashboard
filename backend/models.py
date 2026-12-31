from datetime import UTC, date, datetime
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, EmailStr, Field, StringConstraints, field_validator, model_validator

Status = Literal["active", "follow_up", "inactive"]
BloodType = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Unknown"]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class InputModel(BaseModel):
    """Reject mistyped input fields instead of silently discarding them."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class PostalAddress(InputModel):
    line1: Annotated[str, Field(min_length=1, max_length=300)]
    line2: Annotated[str, Field(max_length=100)] = ""
    city: Annotated[str, Field(max_length=100)] = ""
    region: Annotated[str, Field(max_length=100)] = ""
    postal_code: Annotated[str, Field(max_length=100)] = ""
    country: Annotated[str, Field(max_length=100)] = ""

    def formatted(self):
        region_postal = " ".join(part for part in (self.region, self.postal_code) if part)
        return ", ".join(part for part in (self.line1, self.line2, self.city, region_postal, self.country) if part)


class PatientInput(InputModel):
    first_name: ShortText
    last_name: ShortText
    date_of_birth: date
    email: EmailStr
    phone: Annotated[str, Field(min_length=7, max_length=32, pattern=r"^[0-9+(). xX#-]+$")]
    address: Annotated[str, Field(min_length=1, max_length=300)]
    blood_type: BloodType
    status: Status
    allergies: Annotated[list[ShortText], Field(max_length=30)]
    conditions: Annotated[list[ShortText], Field(max_length=30)]
    last_visit: date | None = None
    middle_name: ShortText | None = None
    preferred_name: ShortText | None = None
    postal_address: PostalAddress | None = None
    primary_care_clinician: ShortText | None = None
    next_appointment: date | None = None

    @model_validator(mode="after")
    def validate_dates(self):
        if self.postal_address is not None:
            self.address = self.postal_address.formatted()
            if len(self.address) > 300:
                raise ValueError("The combined address must be 300 characters or fewer.")
        today = datetime.now(UTC).date()
        if self.date_of_birth > today:
            raise ValueError("Date of birth must be today or earlier.")
        if self.last_visit and not self.date_of_birth <= self.last_visit <= today:
            raise ValueError("Last visit must fall between birth and today.")
        if self.next_appointment and self.next_appointment < self.date_of_birth:
            raise ValueError("Next appointment must be on or after the date of birth.")
        return self


class Patient(PatientInput):
    id: int
    age: int


class PatientPage(BaseModel):
    items: list[Patient]
    total: int
    page: int
    page_size: int
    counts: dict[Status, int]


class RecoveryUpdate(InputModel):
    procedure: ShortText
    performed_on: date
    status: Literal["recovering", "resolved"] = "recovering"
    estimated_days: Annotated[int, Field(ge=1, le=730)] | None = 42

    @field_validator("procedure")
    @classmethod
    def normalize_procedure(cls, value):
        return " ".join(value.split())


class OverviewCounts(BaseModel):
    scheduled_today: int
    scheduled_this_week: int
    seen_this_month: int


class NoteInput(InputModel):
    timestamp: AwareDatetime
    content: Annotated[str, Field(min_length=1, max_length=4000)]
    recovery: RecoveryUpdate | None = None

    @model_validator(mode="after")
    def validate_procedure_date(self):
        if self.recovery and self.recovery.performed_on > self.timestamp.astimezone(UTC).date():
            raise ValueError("The procedure date must be on or before the note date.")
        return self


class Note(NoteInput):
    id: int


class OngoingRecovery(BaseModel):
    procedure: str
    performed_on: date
    source_note_id: int
    expected_end: date
    within_estimate: bool


class Summary(BaseModel):
    name: str
    age: int
    blood_type: BloodType
    conditions: list[str]
    allergies: list[str]
    narrative: str
    source_note_ids: list[int]
    recoveries: list[OngoingRecovery]

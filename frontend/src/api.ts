export const statuses = {
  active: "Active",
  follow_up: "Needs follow-up",
  inactive: "Inactive",
} as const;

export const bloodTypes = [
  "Unknown",
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const;
export type Status = keyof typeof statuses;

export interface PostalAddress {
  line1: string;
  line2: string;
  city: string;
  region: string;
  postal_code: string;
  country: string;
}

export interface PatientInput {
  first_name: string;
  middle_name: string | null;
  last_name: string;
  date_of_birth: string;
  email: string;
  phone: string;
  address: string;
  postal_address: PostalAddress | null;
  blood_type: (typeof bloodTypes)[number];
  status: Status;
  allergies: string[];
  conditions: string[];
  last_visit: string | null;
  preferred_name: string | null;
  primary_care_clinician: string | null;
  next_appointment: string | null;
}
export interface Patient extends PatientInput {
  id: number;
  age: number;
}
export interface PatientPage {
  items: Patient[];
  total: number;
  page: number;
  page_size: number;
  counts: Record<Status, number>;
}
export interface RecoveryUpdate {
  procedure: string;
  performed_on: string;
  status?: "recovering" | "resolved";
  estimated_days: number | null;
}
export interface NoteInput {
  timestamp: string;
  content: string;
  recovery?: RecoveryUpdate;
}
export interface Note extends Omit<NoteInput, "recovery"> {
  id: number;
  recovery: RecoveryUpdate | null;
}
export interface Summary {
  name: string;
  age: number;
  blood_type: PatientInput["blood_type"];
  conditions: string[];
  allergies: string[];
  narrative: string;
  source_note_ids: number[];
  recoveries: Array<{
    procedure: string;
    performed_on: string;
    source_note_id: number;
    expected_end: string;
    within_estimate: boolean;
  }>;
}

export interface OverviewCounts {
  scheduled_today: number;
  scheduled_this_week: number;
  seen_this_month: number;
}

interface ValidationIssue {
  loc: Array<string | number>;
  msg: string;
}
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string | ValidationIssue[],
  ) {
    super(
      typeof detail === "string" ? detail : "Check the highlighted fields.",
    );
  }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api" + path, {
      ...init,
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    throw new Error(
      "Couldn’t reach the registry. Check your connection and try again.",
    );
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      data?.detail ?? "The registry couldn't complete this request. Try again.",
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export const keys = {
  list: ["patients"] as const,
  chart: (id: string) => ["chart", id] as const,
  notes: (id: string) => ["chart", id, "notes"] as const,
  summary: (id: string) => ["chart", id, "summary"] as const,
};

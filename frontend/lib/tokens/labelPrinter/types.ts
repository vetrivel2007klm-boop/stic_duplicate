/**
 * Everything needed to render one physical token label. Deliberately decoupled from the API shapes:
 * the caller maps an issued token onto this payload, so the printing module has no network dependency.
 */
export interface TokenPrintPayload {
  name: string;
  instituteId: string;
  category: "Student" | "Intern";
  /** Department for students, startup name for interns. */
  dept?: string | null;
  /** Year of study; students only. */
  year?: number | string | null;
  session: "BREAKFAST" | "LUNCH" | "DINNER";
  /** Pre-formatted date, e.g. 18-10-2026. */
  date: string;
  tokenNumber: string;
}

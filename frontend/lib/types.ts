export interface Student {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  regno: string;
  universityRollNo?: string | null;
  domain?: string | null;
  department: string;
  deptId?: string | null;
  college: string;
  collegeId?: string | null;
  
  enrollmentId: string;
  internship: string | null;
  projectId: string | null;
  stipend: boolean | null;
  status: "Pending" | "Assigned" | "Studying" | "NIL";
  startDate: string;
  endDate: string;
  offerLetterUrl: string | null;
  completionLetterUrl: string | null;
  profilePicture: string | null;
  createdAt: string;
  internshipState: 'pending' | 'assigned' | 'studying' | 'Nil' | null;
  signedOfferUrl: string | null;
  signedOfferStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED' | string | null;
  signedOfferRejectionReason?: string | null;
  internshipId: string | null;
  completedAt: string | null;
  odLetterUrl: string | null;
  projectDocumentUrl: string | null;
  mentorId: string | null;
  mentorName: string | null;
  attendance_percentage:number,
  allDaysPresent?: boolean;
  year?: string | null;
  passoutYear?: number | null;
  durationDays?: number | null;
  
}

export interface AttendanceLog {
  id: string;
  studentId: string;
  date: string;
  isPresent: boolean;
  checkIn: string | null;
  checkOut: string | null;
  isNightStay: boolean;
  isHalfDay: boolean;
}

export interface DocTemplate {
  id: string;
  type: "offer" | "completion";
  content: string;
}

export interface Project {
  id: string;
  project_name: string;
  des?: string | null;
  project_status: boolean;
  pending_count: number;
  active_count: number;
  completed_count: number;
  total_count: number;
}

export interface ProjectStudent {
  id: string;  // UUID
  name: string;
  regno: string;
  university_roll_no?: string | null;
  domain?: string | null;
  idno: string;
  email: string;
  passoutyear: number;
  department: string | null;
  college: string | null;
  internship_id: string;
  stipend: boolean;
  internship_status: boolean;
  start_date: string;
  end_date: string;
  state: 'pending' | 'assigned' | 'studying' | 'Nil';
}

export interface InternshipRecord {
  id: string | number;
  stu_id?: string;
  student_name?: string;
  regno?: string;
  university_roll_no?: string | null;
  domain?: string | null;
  project_id: string | number | null;
  project_name?: string;
  project_status?: boolean;
  stipend: boolean;
  status: 'VPENDING' | 'ONGOING' | 'COMPELETED' | boolean;
  start_date: string | null;
  end_date: string | null;
  duration_days?: number | null;
  student?: string;  // UUID
  state?: 'pending' | 'assigned' | 'studying' | 'Nil';
  ofr_ltr_url?: string | null;
  offer_letter_url?: string | null;
  signed_offer_url?: string | null;
  signed_offer_status?: 'PENDING' | 'VERIFIED' | 'REJECTED' | string | null;
  signed_offer_rejection_reason?: string | null;
  od_ltr_url?: string | null;
  comp_cert_url?: string | null;
  project_document_url?: string | null;
  all_days_present?: boolean;
  offer_generated_at?: string | null;
  signed_uploaded_at?: string | null;
  activated_at?: string | null;
  completed_at?: string | null;
  updated_at?: string | null;
  updated_by?: string | null;
  created_at?: string | null;
}

export interface StudentSearchResult {
  id: string;  // UUID
  name: string;
  regno: string;
  email: string;
  department: string | null;
  college: string | null;
}

export interface StudentPortalProfile {
  id: string;  // UUID
  name: string;
  regno: string;
  university_roll_no?: string | null;
  domain?: string | null;
  idno: string;
  od_letter_url: string | null;
  email: string;
  phone: string | null;
  department: string | null;
  college: string | null;
  internship_id: string | number | null;
  project_name: string | null;
  start_date: string | null;
  end_date: string | null;
  duration_days?: number | null;
  state: 'pending' | 'assigned' | 'studying' | 'Nil' | null;
  completed_at: string | null;
}

export interface StudentAttendanceRecord {
  id: string;
  date: string;
  check_in: string | null;
  check_out: string | null;
  is_night_stay: boolean;
  is_half_day: boolean;
  status: boolean;
}

export interface AllocatedStudent {
  id: string;
  sid?: string;
  name: string;
  regno: string;
  university_roll_no?: string | null;
  domain?: string | null;
  email?: string;
  phone?: string;
  year?: string | null;
  department?: string | null;
  college?: string | null;
  project?: string | null;
  internship_id?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  duration_days?: number | null;
  status?: 'VPENDING' | 'ONGOING' | 'COMPELETED' | string;
  attendance_percentage?: number;
  all_days_present?: boolean;
  offer_letter_url?: string | null;
  signed_offer_url?: string | null;
  signed_offer_status?: 'PENDING' | 'VERIFIED' | 'REJECTED' | string | null;
  signed_offer_rejection_reason?: string | null;
  od_letter_url?: string | null;
  project_document_url?: string | null;
  comp_cert_url?: string | null;
}

export interface Mentor {
  id: string;
  mid?: string;
  userId?: string | null;
  name: string;
  email?: string;
  phone?: string;
  is_first_login?: boolean;
  role?: string;
  allocated_count?: number;
  students?: AllocatedStudent[];
}

export interface OfferLetterContent {
  subject: string;
  bodyParagraph: string;
  inchargeName: string;
  coordinatorName: string;
  cooName: string;
  year?: string;
  regNo?: string;
  domain?: string;
  days?: string;
}

export interface CompletionLetterContent {
  studentName?: string;
  projectName?: string;
  startDate?: string;
  endDate?: string;
  issueDate?: string;
  achievementParagraph: string;
  signatoryName?: string;
  signatoryTitle?: string;
}


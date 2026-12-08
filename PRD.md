# Product Requirements Document (PRD)

## STIC Student - Internship Management System

**Version:** 1.0
**Last Updated:** March 16, 2026
**Product Owner:** STIC (Student Incubation Center), Sri Sairam Institute of Technology

---

## 1. Executive Summary

### 1.1 Product Overview
STIC Student is a comprehensive web-based internship management system designed to streamline the complete lifecycle of student internships at the Student Incubation Center (STIC). The platform provides dual portals for administrators and students, enabling efficient management of internship assignments, attendance tracking, document generation, and performance analytics.

### 1.2 Problem Statement
Educational institutions managing internship programs face several challenges:
- Manual tracking of student internships and attendance is time-consuming and error-prone
- Document generation and management (offer letters, signed documents) lacks automation
- No centralized system to track student status across different states (Pending, Active, On Duty, etc.)
- Limited visibility into attendance patterns and internship completion rates
- Difficult to manage multiple projects and bulk student operations
- Students lack a dedicated portal to view their status and upload required documents

### 1.3 Solution
STIC Student provides an end-to-end digital solution that:
- Automates internship lifecycle management from offer generation to completion
- Integrates barcode scanning for quick attendance marking
- Provides role-based portals with appropriate permissions
- Generates professional offer letters automatically
- Stores documents securely in cloud storage (AWS S3)
- Offers comprehensive analytics and reporting dashboards
- Supports bulk operations for scalability

### 1.4 Success Metrics
- **Efficiency**: Reduce manual administrative time by 70%
- **Accuracy**: Achieve 99%+ attendance tracking accuracy with barcode scanning
- **Adoption**: 100% student engagement through dedicated portal
- **Completion**: Track and improve internship completion rates
- **Satisfaction**: User satisfaction score > 4.5/5

---

## 2. Target Users

### 2.1 Primary Users

#### Administrator (Program Coordinators)
- **Profile**: Academic staff responsible for managing STIC internship programs
- **Goals**:
  - Efficiently manage large volumes of students
  - Track attendance and internship progress
  - Generate reports for management
  - Ensure compliance and documentation
- **Pain Points**:
  - Manual data entry and tracking
  - Document generation and management
  - Attendance marking for 100+ students
- **Technical Skills**: Moderate (comfortable with web applications)

#### Students (Interns)
- **Profile**: Engineering students participating in STIC internship programs
- **Age Range**: 18-22 years
- **Goals**:
  - View internship details and status
  - Track their attendance
  - Upload required documents
  - Manage their profile
- **Pain Points**:
  - Lack of visibility into their status
  - Manual submission of documents
  - Uncertainty about attendance records
- **Technical Skills**: High (digital natives, smartphone users)

### 2.2 Secondary Users

#### Senior Management
- **Profile**: Department heads and college administration
- **Goals**: Strategic oversight, compliance monitoring, program effectiveness
- **Needs**: Analytics, reports, aggregate metrics

---

## 3. Product Features

### 3.1 User Authentication & Authorization

#### FR-1.1: Admin Login
**Priority:** P0 (Critical)
**Description:** Administrators authenticate using email and password credentials.

**Acceptance Criteria:**
- Login form with email and password fields
- JWT token-based authentication
- Role verification (admin role required)
- Token validity: 24 hours
- Secure password hashing
- Error handling for invalid credentials
- Redirect to dashboard on successful login

**Technical Requirements:**
- POST /login endpoint
- JWT token generation with HS256 algorithm
- LocalStorage for token persistence
- Protected route middleware

#### FR-1.2: Student Login
**Priority:** P0 (Critical)
**Description:** Students authenticate using their registration number and password.

**Acceptance Criteria:**
- Separate login page at /student-login
- Registration number and password fields
- Default password: Registration number
- Mandatory password change on first login
- JWT token with student role
- Redirect to student dashboard

**Technical Requirements:**
- POST /student/login endpoint
- First-login detection logic
- Password change enforcement flow

#### FR-1.3: Password Management
**Priority:** P1 (High)
**Description:** Secure password reset and change functionality.

**Acceptance Criteria:**
- Admin can reset any student password (to registration number)
- Students can change their password from portal
- Password validation rules (minimum length, complexity)
- Current password verification for changes
- Success/failure notifications

**Technical Requirements:**
- POST /students/{id}/reset-password (admin)
- PUT /student/portal/change-password (student)
- Secure password hashing (bcrypt or similar)

---

### 3.2 Student Management

#### FR-2.1: Add Student (Individual)
**Priority:** P0 (Critical)
**Description:** Admin can add individual students to the system.

**Acceptance Criteria:**
- Form with fields: Name, Registration Number, Email, Phone, Department, Organization, Passout Year
- Email format validation (regno@sairamtap.edu.in)
- Registration number uniqueness check
- Auto-save on submit
- Success confirmation with student details
- Navigation to student list after creation

**Technical Requirements:**
- POST /students endpoint
- Database validation and constraint enforcement
- Error handling for duplicates

#### FR-2.2: Auto-Fill from Enrollment ID
**Priority:** P1 (High)
**Description:** System automatically populates student details based on enrollment ID format.

**Format:** ORG(3) + YY(2) + DEPT(2) + NUM(3+)
**Example:** SEC24SC030

**Acceptance Criteria:**
- Parse enrollment ID on input
- Auto-fill:
  - Email: {regno}@sairamtap.edu.in
  - Passout Year: YY + 4 + 2000
  - Department (from code)
  - Organization (from code)
- Support for 2 organizations (SIT, SEC)
- Support for 15 departments (CS, AI, SC, IT, CB, AM, CJ, ME, MU, EE, EC, EI, IC, CE, PR)
- Fallback to manual entry if parsing fails
- Visual feedback on successful parse

**Technical Requirements:**
- GET /students/autofill/{enrollment_id} endpoint
- Regex-based parsing logic
- Department and organization mapping tables

#### FR-2.3: Bulk Student Upload (CSV)
**Priority:** P1 (High)
**Description:** Admin can upload multiple students via CSV file.

**Acceptance Criteria:**
- CSV file upload interface
- Template download option
- Required columns: name, regno, email, phone, department, organization, passout_year
- Validation of each row
- Error reporting with line numbers
- Success summary (X students added, Y failed)
- Preview before final submission (optional)

**Technical Requirements:**
- POST /students/bulk-upload-csv endpoint
- CSV parsing library
- Transaction-based processing (rollback on errors)
- Maximum file size: 5MB
- Maximum rows: 1000 per upload

#### FR-2.4: Bulk Student Upload (JSON)
**Priority:** P2 (Medium)
**Description:** API endpoint for programmatic bulk student creation.

**Acceptance Criteria:**
- JSON array of student objects
- Batch processing
- Validation errors returned for each failed record
- Success IDs returned for created records

**Technical Requirements:**
- POST /students/bulk endpoint
- JSON schema validation

#### FR-2.5: View Student List
**Priority:** P0 (Critical)
**Description:** Admin views a paginated, searchable list of all students.

**Acceptance Criteria:**
- Table with columns: Name, Reg No, Email, Phone, Department, Status, Actions
- Search by: name, registration number, email
- Filter by: Status (All, Pending, Assigned, Bench, Studying, NIL)
- Filter by: Department
- Status badge with color coding
- Pagination (20 students per page)
- Sort by: Name, Registration Number, Status
- Loading states during data fetch

**Technical Requirements:**
- GET /students endpoint with query parameters
- Frontend debounced search (300ms)
- Backend indexed queries for performance

#### FR-2.6: View Student Details
**Priority:** P1 (High)
**Description:** Admin views comprehensive details of a single student.

**Acceptance Criteria:**
- Student profile card with all personal information
- Current internship details (if any)
- Current state with visual badge
- Internship history table with:
  - Project name
  - Start/End dates
  - Status (Pending/Active/Completed)
  - Actions (View documents, Activate, Complete)
- Attendance summary statistics
- Action buttons: Edit, Reset Password, Delete

**Technical Requirements:**
- GET /students/{id} endpoint
- GET /students/{id}/internships endpoint
- Related data joins for efficient loading

#### FR-2.7: Edit Student
**Priority:** P1 (High)
**Description:** Admin can update student information.

**Acceptance Criteria:**
- Pre-filled form with existing data
- Editable fields: Name, Email, Phone, Department, Organization, Passout Year
- Registration number is read-only (primary identifier)
- Validation rules applied
- Audit trail (updated_at timestamp)

**Technical Requirements:**
- PUT /students/{id} endpoint
- Optimistic locking (version check)
- Audit fields updated automatically

#### FR-2.8: Delete Student
**Priority:** P2 (Medium)
**Description:** Admin can remove a student from the system.

**Acceptance Criteria:**
- Confirmation dialog with warning message
- Cannot delete if student has active internship (business rule)
- Soft delete (archived) vs hard delete option
- Success/failure notification
- Cascade handling for related records

**Technical Requirements:**
- DELETE /students/{id} endpoint
- Foreign key constraint checks
- Archive flag for soft delete

#### FR-2.9: Reset Student Password
**Priority:** P1 (High)
**Description:** Admin resets a student's password to default.

**Acceptance Criteria:**
- Button in student details view
- Confirmation dialog
- Reset password to registration number
- Force first-login flag set
- Success notification

**Technical Requirements:**
- POST /students/{id}/reset-password endpoint
- Password hashing
- First-login flag update

---

### 3.3 Attendance Management

#### FR-3.1: Mark Attendance (Manual)
**Priority:** P0 (Critical)
**Description:** Admin manually marks attendance for students.

**Acceptance Criteria:**
- Date selector (defaults to today)
- List of students with active internships
- Checkbox or toggle for Present/Absent
- Check-in time field (HH:MM)
- Check-out time field (HH:MM)
- Night stay checkbox
- Half day checkbox
- Bulk select all present/absent
- Save button with confirmation
- Real-time count: X present, Y absent

**Technical Requirements:**
- POST /attendance endpoint
- Date validation (cannot mark future dates)
- Duplicate detection (already marked)
- Timezone handling

#### FR-3.2: Mark Attendance (Barcode Scanning)
**Priority:** P1 (High)
**Description:** Admin scans student barcodes for quick attendance marking.

**Acceptance Criteria:**
- Barcode input field (auto-focused)
- Scan detection (comma-separated values)
- Real-time feedback:
  - Green checkmark for found student
  - Red X for not found
  - Student name display
- Duplicate scan prevention (already marked today)
- Check-in time auto-populated (current time)
- Batch scan summary: X students marked

**Technical Requirements:**
- Barcode scanner hardware support (USB/Bluetooth)
- POST /attendance/batch-scan endpoint
- Real-time WebSocket updates (optional)
- Comma-delimited parsing

#### FR-3.3: View Daily Attendance
**Priority:** P1 (High)
**Description:** Admin views attendance for a specific date.

**Acceptance Criteria:**
- Date selector
- Table with columns: Name, Reg No, Check-in, Check-out, Duration, Night Stay, Half Day
- Filter by: Present/Absent
- Sort by: Name, Check-in time
- Statistics card: Present count, Absent count, Attendance %
- Export to CSV/Excel button
- Edit attendance button (inline or modal)

**Technical Requirements:**
- GET /attendance/date/{date} endpoint
- Calculated fields (duration)
- Export functionality (frontend CSV generation)

#### FR-3.4: View Student Attendance History
**Priority:** P1 (High)
**Description:** Admin and students view attendance history for a specific student.

**Acceptance Criteria:**
- Student selector (admin) or auto-loaded (student)
- Date range filter
- Table with columns: Date, Check-in, Check-out, Duration, Night Stay, Half Day, Status
- Summary statistics:
  - Total days
  - Present days
  - Absent days
  - Attendance percentage
- Calendar view (optional)
- Export to PDF button

**Technical Requirements:**
- GET /students/{id}/attendance endpoint (admin)
- GET /student/portal/attendance endpoint (student)
- Date range query optimization

#### FR-3.5: Toggle Night Stay
**Priority:** P2 (Medium)
**Description:** Admin marks if a student stayed overnight.

**Acceptance Criteria:**
- Toggle switch on attendance record
- Immediate save on toggle
- Visual indicator (icon or badge)
- Audit trail

**Technical Requirements:**
- PUT /attendance/{id}/night-stay endpoint
- Boolean field update

#### FR-3.6: Toggle Half Day
**Priority:** P2 (Medium)
**Description:** Admin marks if a student attended half day.

**Acceptance Criteria:**
- Toggle switch on attendance record
- Immediate save on toggle
- Visual indicator (icon or badge)
- Affects attendance statistics (0.5 count)

**Technical Requirements:**
- PUT /attendance/{id}/half-day endpoint
- Boolean field update
- Statistics recalculation

---

### 3.4 Project Management

#### FR-4.1: Create Project
**Priority:** P0 (Critical)
**Description:** Admin creates a new internship project.

**Acceptance Criteria:**
- Form with fields: Project Name, Description (optional)
- Unique project name validation
- Default status: Active
- Success confirmation
- Redirect to project list

**Technical Requirements:**
- POST /projects endpoint
- Name uniqueness constraint
- Auto-generated ID

#### FR-4.2: View Project List
**Priority:** P1 (High)
**Description:** Admin views all projects with statistics.

**Acceptance Criteria:**
- Card or table view
- Display per project:
  - Project name
  - Total interns (all time)
  - Pending (offer generated, not activated)
  - Active (currently interning)
  - Completed (finished internships)
  - Active/Inactive toggle
- Search by project name
- Filter by status (Active/Inactive)
- Sort by name, total interns

**Technical Requirements:**
- GET /projects endpoint
- Aggregated counts (SQL JOIN with internships)
- Efficient queries with indexes

#### FR-4.3: View Project Details
**Priority:** P1 (High)
**Description:** Admin views detailed information about a project.

**Acceptance Criteria:**
- Project information card
- Statistics dashboard (same as list view)
- Table of all students assigned to this project:
  - Name, Reg No, Status, Start Date, End Date, Actions
- Filter students by status
- Add intern button (quick assign modal)

**Technical Requirements:**
- GET /projects/{id} endpoint
- GET /projects/{id}/students endpoint
- Related data loading

#### FR-4.4: Edit Project
**Priority:** P1 (High)
**Description:** Admin updates project information.

**Acceptance Criteria:**
- Pre-filled form
- Editable fields: Name, Description
- Validation rules
- Audit trail

**Technical Requirements:**
- PUT /projects/{id} endpoint
- Update timestamp management

#### FR-4.5: Delete Project
**Priority:** P2 (Medium)
**Description:** Admin deletes a project.

**Acceptance Criteria:**
- Confirmation dialog with warning
- Cannot delete if project has active internships
- Can delete if all internships are completed
- Cascade handling for orphaned data

**Technical Requirements:**
- DELETE /projects/{id} endpoint
- Foreign key constraint checks
- Business rule enforcement

#### FR-4.6: Toggle Project Active Status
**Priority:** P2 (Medium)
**Description:** Admin can activate or deactivate a project.

**Acceptance Criteria:**
- Toggle switch on project card/details
- Active projects appear in assignment dropdowns
- Inactive projects hidden from new assignments
- Does not affect existing internships

**Technical Requirements:**
- PATCH /projects/{id}/status endpoint
- Boolean flag update
- Filtered queries in assignment flows

---

### 3.5 Internship Lifecycle Management

#### FR-5.1: Create Internship Assignment
**Priority:** P0 (Critical)
**Description:** Admin assigns a student to a project, creating an internship record.

**Acceptance Criteria:**
- Form with fields:
  - Student (dropdown/search)
  - Project (dropdown of active projects)
  - Start Date (date picker)
  - End Date (date picker)
  - Stipend (Yes/No toggle)
- Validation:
  - End date > Start date
  - Student not already active in another internship
- Initial state: "pending"
- Success notification
- Auto-navigate to offer letter generation

**Technical Requirements:**
- POST /internships endpoint
- Date validation
- State management initialization
- Foreign key constraints

#### FR-5.2: Generate Offer Letter
**Priority:** P0 (Critical)
**Description:** System generates a professional PDF offer letter.

**Acceptance Criteria:**
- Triggered after internship creation or manually from details view
- PDF includes:
  - STIC header with logo and organization details
  - Date of generation
  - Student name and registration number
  - Project name and description
  - Internship duration (start and end dates)
  - Stipend status
  - Terms and conditions
  - Signature section (student, admin)
- PDF uploaded to AWS S3
- Presigned URL generated (1-hour validity)
- Offer generation timestamp recorded
- Download button available

**Technical Requirements:**
- POST /internships/{id}/offer-letter endpoint
- ReportLab (backend) or jsPDF (frontend) for PDF generation
- AWS S3 integration with boto3
- S3 folder structure: `offer-letters/{student_id}/{internship_id}/offer.pdf`
- Presigned URL generation

#### FR-5.3: Upload Signed Offer Letter (Student)
**Priority:** P0 (Critical)
**Description:** Student uploads the signed offer letter PDF from their portal.

**Acceptance Criteria:**
- File upload component on student dashboard
- Accept only PDF files (< 5MB)
- Preview selected file before upload
- Upload progress indicator
- Success confirmation with timestamp
- Notification sent to admin (optional)
- Badge/indicator changes from "Upload Pending" to "Awaiting Activation"

**Technical Requirements:**
- POST /student/portal/signed-offer/{internship_id} endpoint
- Multipart form data handling
- File validation (type, size)
- S3 upload to `signed-offers/{student_id}/{internship_id}/signed.pdf`
- Timestamp recording (signed_offer_uploaded_at)

#### FR-5.4: Upload Signed Offer Letter (Admin)
**Priority:** P1 (High)
**Description:** Admin can upload signed offer on behalf of student.

**Acceptance Criteria:**
- Upload button on internship details view
- Same functionality as student upload
- Audit trail (uploaded by admin)

**Technical Requirements:**
- POST /internships/{id}/signed-offer endpoint
- Same file handling as student upload

#### FR-5.5: Activate Internship
**Priority:** P0 (Critical)
**Description:** Admin reviews and activates an internship after signed offer is uploaded.

**Acceptance Criteria:**
- "Activate" button visible only if:
  - State is "pending"
  - Signed offer is uploaded
- Confirmation dialog showing:
  - Student name
  - Project name
  - Start and end dates
- On confirm:
  - State changes to "assigned"
  - Status changes to "active"
  - Activation timestamp recorded
- Student appears in attendance marking screens
- Email notification to student (optional)

**Technical Requirements:**
- PATCH /internships/{id}/activate endpoint
- State transition validation
- Status update
- Timestamp management (activated_at)

#### FR-5.6: Complete Internship
**Priority:** P0 (Critical)
**Description:** Admin marks an internship as completed.

**Acceptance Criteria:**
- "Complete" button visible only for active internships
- Confirmation dialog
- On confirm:
  - State changes to "bench"
  - Status changes to "inactive"
  - Completion timestamp recorded
- Student removed from attendance marking screens
- Student can still view internship history

**Technical Requirements:**
- PATCH /internships/{id}/complete endpoint
- State transition validation
- Status update
- Timestamp management (completed_at)

#### FR-5.7: Extend Internship
**Priority:** P1 (High)
**Description:** Admin extends the end date of an active internship.

**Acceptance Criteria:**
- "Extend" button on internship details
- Modal with:
  - Current end date (read-only)
  - New end date (date picker)
  - Reason (optional text)
- Validation: New end date > Current end date
- Confirmation required
- Extension timestamp recorded
- History log of extensions (optional)

**Technical Requirements:**
- PUT /internships/{id}/extend endpoint
- Date validation
- Timestamp management (extended_at)

#### FR-5.8: Manual State Change
**Priority:** P2 (Medium)
**Description:** Admin can manually change internship state for exception handling.

**Acceptance Criteria:**
- Dropdown to select state:
  - pending
  - assigned (active)
  - bench (completed)
  - studying (OD)
  - nil (no internship)
- Confirmation dialog with warning
- Reason field (optional)
- Audit trail with admin ID and timestamp

**Technical Requirements:**
- PUT /internships/{id}/state endpoint
- State validation (allowed transitions)
- Audit fields (updated_by, updated_at)

#### FR-5.9: View Internship Documents
**Priority:** P1 (High)
**Description:** Admin and students can view generated and uploaded documents.

**Acceptance Criteria:**
- Document section showing:
  - Offer Letter (if generated)
  - Signed Offer Letter (if uploaded)
  - OD Letter (if uploaded, for studying status)
- Each document shows:
  - Document type
  - Upload timestamp
  - View/Download button
- Presigned URLs generated on-demand
- Handle missing documents gracefully

**Technical Requirements:**
- GET /internships/{id}/documents endpoint
- S3 presigned URL generation
- URL expiration: 1 hour
- Re-fetch URL if expired

---

### 3.6 Student Portal

#### FR-6.1: View Student Profile
**Priority:** P1 (High)
**Description:** Student views their personal profile information.

**Acceptance Criteria:**
- Profile card displaying:
  - Name
  - Registration Number
  - Email
  - Phone Number (editable)
  - Department
  - Organization
  - Passout Year
- Edit phone number inline or via modal
- Save button with validation

**Technical Requirements:**
- GET /student/portal endpoint
- PUT /student/portal/phone endpoint
- Phone number validation (10 digits)

#### FR-6.2: View Current Internship
**Priority:** P1 (High)
**Description:** Student views their current internship details.

**Acceptance Criteria:**
- Internship card showing:
  - Project name
  - Start and end dates
  - Status badge (Pending/Active/Completed)
  - Days elapsed / Total days
  - Progress bar
- If no active internship: "No internship assigned" message
- If state is "pending": Upload signed offer button
- If state is "studying": Upload OD letter button

**Technical Requirements:**
- GET /student/portal endpoint (includes internship)
- Calculated fields (days elapsed, progress %)

#### FR-6.3: Upload Signed Offer Letter
**Priority:** P0 (Critical)
**Description:** Student uploads signed offer letter (described in FR-5.3).

**See FR-5.3 for details.**

#### FR-6.4: Upload OD Letter
**Priority:** P2 (Medium)
**Description:** Student uploads On Duty (OD) letter if they are in studying status.

**Acceptance Criteria:**
- Upload button visible only if state is "studying" or manually set
- File upload (PDF, < 5MB)
- Preview before upload
- Upload progress indicator
- Success confirmation
- Timestamp recorded
- Admin receives notification for approval

**Technical Requirements:**
- POST /student/portal/upload-od-letter endpoint
- File validation
- S3 upload to `od-letters/{student_id}/od.pdf`
- Timestamp recording

#### FR-6.5: View Attendance History
**Priority:** P1 (High)
**Description:** Student views their attendance records.

**Acceptance Criteria:**
- Attendance summary:
  - Total days
  - Present days
  - Absent days
  - Attendance percentage
- Table with columns: Date, Check-in, Check-out, Duration, Night Stay, Half Day
- Date range filter
- Sort by date (descending)
- Export to PDF button

**Technical Requirements:**
- GET /student/portal/attendance endpoint
- Date range filtering
- PDF generation for export

#### FR-6.6: Change Password
**Priority:** P1 (High)
**Description:** Student changes their password.

**Acceptance Criteria:**
- Form with fields:
  - Current Password
  - New Password
  - Confirm New Password
- Validation:
  - Current password verified
  - New password meets complexity rules (min 8 chars, 1 uppercase, 1 number)
  - Confirm password matches new password
- Success notification
- Auto-logout after change (force re-login)

**Technical Requirements:**
- PUT /student/portal/change-password endpoint
- Password verification
- Secure hashing
- Token invalidation

#### FR-6.7: First Login Password Change
**Priority:** P1 (High)
**Description:** Students are forced to change password on first login.

**Acceptance Criteria:**
- Detect first login (flag in database)
- Redirect to password change screen (cannot skip)
- Show explanatory message: "For security, please change your default password"
- After successful change: clear first-login flag and proceed to dashboard

**Technical Requirements:**
- First-login flag (boolean in student table)
- Middleware to intercept routes
- Password change enforcement flow

---

### 3.7 Dashboard & Analytics

#### FR-7.1: Admin Dashboard Overview
**Priority:** P1 (High)
**Description:** Admin views key metrics and visualizations on the main dashboard.

**Metrics Cards:**
- **Total Footprint**: Count of all students who have/had internships
- **Active Footprint**: Count of students currently in active internships
- **Today's Attendance**: Present/Total active students
- **Average Attendance Rate**: Overall % across all days
- **Completion Rate**: % of internships completed successfully

**Visualizations:**
- **Status Distribution**: Pie chart (Pending, Active, Bench, Studying, NIL)
- **Department-wise Resource Utilization**: Bar chart showing active interns per department
- **Top Performers**: List of students with highest attendance %
- **Attendance Trend**: Line graph of daily attendance over last 30 days
- **Recent Students**: Last 10 students added
- **Upcoming Completions**: Internships ending within next 15 days

**Quick Actions:**
- Add Student button
- Mark Attendance button
- Create Project button

**Technical Requirements:**
- GET /dashboard/metrics endpoint
- GET /dashboard/charts/{chart_type} endpoints
- Efficient aggregate queries
- Frontend charting library (Chart.js, Recharts)
- Real-time updates via polling (30s interval) or WebSocket

#### FR-7.2: Student Dashboard Overview
**Priority:** P1 (High)
**Description:** Student views personalized dashboard.

**Sections:**
- Welcome message with student name
- Current Internship card (FR-6.2)
- Attendance Summary card (FR-6.5)
- Quick Actions:
  - Upload Signed Offer (if pending)
  - Upload OD Letter (if studying)
  - View Full Attendance History
  - Change Password
- Announcements section (optional)

**Technical Requirements:**
- GET /student/portal endpoint (consolidated data)
- Responsive cards layout

---

### 3.8 Department & Organization Management

#### FR-8.1: Create Department
**Priority:** P2 (Medium)
**Description:** Admin creates a new department.

**Acceptance Criteria:**
- Form with fields: Name, Code (2-3 chars)
- Unique code validation
- Success notification

**Technical Requirements:**
- POST /departments endpoint
- Code uniqueness constraint

#### FR-8.2: View Departments
**Priority:** P2 (Medium)
**Description:** Admin views list of all departments.

**Acceptance Criteria:**
- Table with columns: Name, Code, Student Count
- Search by name or code
- Edit/Delete actions

**Technical Requirements:**
- GET /departments endpoint
- Student count aggregation

#### FR-8.3: Create Organization
**Priority:** P2 (Medium)
**Description:** Admin creates a new organization (college).

**Acceptance Criteria:**
- Form with fields: Name, Code (3 chars), Address, Contact
- Unique code validation
- Success notification

**Technical Requirements:**
- POST /organizations endpoint
- Code uniqueness constraint

#### FR-8.4: View Organizations
**Priority:** P2 (Medium)
**Description:** Admin views list of all organizations.

**Acceptance Criteria:**
- Table with columns: Name, Code, Student Count
- Search by name or code
- Edit/Delete actions

**Technical Requirements:**
- GET /organizations endpoint
- Student count aggregation

---

## 4. Non-Functional Requirements

### 4.1 Performance

#### NFR-1.1: Page Load Time
- **Requirement**: Dashboard loads within 2 seconds on standard broadband connection
- **Measurement**: Lighthouse performance score > 90
- **Approach**:
  - Code splitting
  - Lazy loading
  - Image optimization
  - API response caching

#### NFR-1.2: API Response Time
- **Requirement**: 95th percentile API response time < 500ms
- **Measurement**: Server-side monitoring (APM tools)
- **Approach**:
  - Database indexing on frequently queried columns
  - Query optimization
  - Connection pooling
  - Response caching (Redis)

#### NFR-1.3: Concurrent Users
- **Requirement**: Support 200 concurrent users without degradation
- **Measurement**: Load testing (Apache JMeter, Locust)
- **Approach**:
  - Horizontal scaling (multiple backend instances)
  - Load balancer
  - Database read replicas

#### NFR-1.4: Barcode Scanning Speed
- **Requirement**: Process 50 barcode scans per minute
- **Measurement**: Manual testing with batch scan
- **Approach**:
  - Optimized parsing logic
  - Debouncing unnecessary re-renders
  - Async processing

### 4.2 Security

#### NFR-2.1: Authentication
- **Requirement**: JWT-based authentication with 24-hour tokens
- **Implementation**:
  - HS256 algorithm for token signing
  - Secure secret key (256-bit)
  - Token stored in HttpOnly cookies or LocalStorage
  - Refresh token mechanism (optional)

#### NFR-2.2: Authorization
- **Requirement**: Role-based access control (RBAC)
- **Implementation**:
  - Middleware to verify role on protected routes
  - Admin-only routes: All management endpoints
  - Student-only routes: Portal endpoints
  - Least privilege principle

#### NFR-2.3: Password Security
- **Requirement**: Passwords hashed with bcrypt (cost factor 12)
- **Implementation**:
  - Never store plain-text passwords
  - Password complexity rules enforced
  - Rate limiting on login attempts (5 attempts per 15 minutes)
  - Account lockout after 5 failed attempts

#### NFR-2.4: Data Encryption
- **Requirement**: HTTPS for all communications
- **Implementation**:
  - TLS 1.2+ for production
  - SSL certificate from trusted CA
  - Redirect HTTP to HTTPS

#### NFR-2.5: File Upload Security
- **Requirement**: Validate and sanitize all file uploads
- **Implementation**:
  - File type validation (PDF only for documents)
  - File size limits (5MB max)
  - Virus scanning (optional, ClamAV)
  - S3 bucket access restrictions (presigned URLs only)

#### NFR-2.6: SQL Injection Prevention
- **Requirement**: All database queries use parameterized statements
- **Implementation**:
  - SQLAlchemy ORM (prevents injection)
  - Input validation on all user inputs
  - Escaping special characters

#### NFR-2.7: XSS Prevention
- **Requirement**: All user inputs sanitized before display
- **Implementation**:
  - React's built-in XSS protection (JSX escaping)
  - DOMPurify for rich text (if applicable)
  - Content Security Policy headers

### 4.3 Reliability

#### NFR-3.1: Uptime
- **Requirement**: 99.5% uptime (< 3.65 hours downtime per month)
- **Measurement**: Uptime monitoring (Pingdom, UptimeRobot)
- **Approach**:
  - Health check endpoints
  - Automated failover
  - Regular backups

#### NFR-3.2: Data Backup
- **Requirement**: Daily automated backups with 30-day retention
- **Implementation**:
  - PostgreSQL pg_dump daily
  - S3 bucket versioning enabled
  - Backup testing monthly

#### NFR-3.3: Error Handling
- **Requirement**: Graceful error handling with user-friendly messages
- **Implementation**:
  - Try-catch blocks on all critical operations
  - Generic error messages to users (no stack traces)
  - Detailed error logging for debugging
  - Fallback UI for failed data loads

#### NFR-3.4: Disaster Recovery
- **Requirement**: Recovery Point Objective (RPO) < 24 hours, Recovery Time Objective (RTO) < 4 hours
- **Implementation**:
  - Documented recovery procedures
  - Backup restoration testing
  - Database replication (optional)

### 4.4 Usability

#### NFR-4.1: Responsive Design
- **Requirement**: Support desktop (1920x1080), tablet (768x1024), and mobile (375x667) viewports
- **Measurement**: Manual testing on multiple devices
- **Approach**:
  - Mobile-first CSS with Tailwind
  - Breakpoint-based layouts
  - Touch-friendly buttons (min 44x44px)

#### NFR-4.2: Browser Compatibility
- **Requirement**: Support latest 2 versions of Chrome, Firefox, Safari, Edge
- **Measurement**: Cross-browser testing (BrowserStack)
- **Approach**:
  - Polyfills for older browsers
  - Feature detection
  - Progressive enhancement

#### NFR-4.3: Accessibility (WCAG 2.1 Level AA)
- **Requirement**: Keyboard navigation, screen reader support, color contrast
- **Measurement**: Lighthouse accessibility score > 90, axe DevTools audit
- **Approach**:
  - Semantic HTML
  - ARIA labels where necessary
  - Sufficient color contrast (4.5:1 for text)
  - Focus indicators

#### NFR-4.4: User Feedback
- **Requirement**: Loading states for all async operations, success/error notifications
- **Implementation**:
  - Skeleton screens during data load
  - Toast notifications (success/error/info)
  - Progress bars for file uploads
  - Confirmation dialogs for destructive actions

### 4.5 Scalability

#### NFR-5.1: Database Scalability
- **Requirement**: Support 10,000+ students, 100+ projects, 500,000+ attendance records
- **Approach**:
  - Database indexing on foreign keys
  - Partitioning attendance table by date (optional)
  - Archival strategy for old data (> 2 years)

#### NFR-5.2: File Storage Scalability
- **Requirement**: Support 50,000+ documents in S3
- **Approach**:
  - Hierarchical folder structure
  - S3 Lifecycle policies (move to Glacier after 1 year)
  - CDN for frequently accessed documents (optional)

#### NFR-5.3: API Rate Limiting
- **Requirement**: Prevent abuse with rate limiting
- **Implementation**:
  - 100 requests per minute per user
  - Exponential backoff for retries
  - HTTP 429 response for exceeded limits

### 4.6 Maintainability

#### NFR-6.1: Code Quality
- **Requirement**: Linting, type checking, code reviews
- **Implementation**:
  - ESLint for frontend (Next.js config)
  - Black + Flake8 for backend Python
  - TypeScript for type safety
  - Pre-commit hooks

#### NFR-6.2: Documentation
- **Requirement**: API documentation, code comments, deployment guide
- **Implementation**:
  - OpenAPI/Swagger for API docs
  - Inline code comments for complex logic
  - README with setup instructions
  - Architecture decision records (ADRs)

#### NFR-6.3: Logging
- **Requirement**: Structured logging for debugging and auditing
- **Implementation**:
  - Python logging module with JSON formatter
  - Log levels: DEBUG, INFO, WARNING, ERROR, CRITICAL
  - Log aggregation (ELK stack or CloudWatch)
  - Audit logs for sensitive actions (password resets, state changes)

#### NFR-6.4: Monitoring
- **Requirement**: Application and infrastructure monitoring
- **Implementation**:
  - APM tool (New Relic, Datadog)
  - Error tracking (Sentry)
  - Metrics dashboard (Grafana)
  - Alerts for critical errors

---

## 5. User Experience (UX) Requirements

### 5.1 Design System

#### Color Palette
- **Primary**: Blue gradient (#0D47A1 to #1E88E5)
- **Accent**: Orange (#FF6D00)
- **Success**: Green (#059669)
- **Warning**: Amber (#D97706)
- **Error**: Red (#DC2626)
- **Neutral**: Gray scale (#F9FAFB to #111827)
- **Student Portal Theme**: Purple (#6B46C1 to #9F7AEA)

#### Typography
- **Font Family**: Sora (Google Fonts)
- **Headings**:
  - H1: 2.25rem (36px), bold
  - H2: 1.875rem (30px), semibold
  - H3: 1.5rem (24px), semibold
- **Body**: 1rem (16px), regular
- **Small**: 0.875rem (14px), regular

#### Spacing
- Base unit: 4px
- Common spacing: 8px, 12px, 16px, 24px, 32px, 48px

#### Components
- **Buttons**: Rounded corners (8px), padding (12px 24px), hover states
- **Cards**: White background, shadow, rounded corners (12px)
- **Inputs**: Border, focus ring, error states
- **Badges**: Small, colored, rounded-full
- **Modals**: Centered, backdrop blur, animation (fade + scale)

### 5.2 Navigation

#### Admin Portal
- **Sidebar Navigation**:
  - Dashboard
  - Students
  - Projects
  - Attendance
  - Reports (optional)
  - Settings (optional)
- **Top Bar**:
  - Search (global)
  - Notifications (optional)
  - User profile dropdown (Logout)

#### Student Portal
- **Top Navigation Bar**:
  - Logo
  - Dashboard
  - Profile
  - Attendance
  - Logout
- **Mobile**: Hamburger menu

### 5.3 Interaction Patterns

#### Loading States
- Skeleton screens for initial page load
- Spinners for inline data fetching
- Progress bars for file uploads
- Disable buttons during async operations

#### Empty States
- Illustrations with friendly messages
- Call-to-action buttons
- Example: "No students found. Add your first student!"

#### Error States
- Clear error messages
- Suggestions for resolution
- Retry buttons where applicable
- Example: "Failed to load students. Check your connection and try again."

#### Success Feedback
- Toast notifications (auto-dismiss after 3 seconds)
- Green checkmarks
- Confetti animation for milestone actions (optional)

### 5.4 Animations
- **Page Transitions**: Fade-in (200ms)
- **Modal Open/Close**: Scale + fade (300ms)
- **List Items**: Stagger animation when loading (50ms delay per item)
- **Hover Effects**: Scale-up (1.05), shadow increase
- **Principle**: Animations should be subtle and purposeful, not distracting

---

## 6. Technical Architecture

### 6.1 System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                      Frontend (Next.js)                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐ │
│  │ Admin Portal │  │Student Portal│  │ Shared Utils │ │
│  └──────────────┘  └──────────────┘  └──────────────┘ │
│         │                  │                  │         │
└─────────┼──────────────────┼──────────────────┼─────────┘
          │                  │                  │
          └──────────────────┴──────────────────┘
                             │ HTTPS
                             ▼
          ┌──────────────────────────────────────┐
          │      API Gateway / Load Balancer     │
          └──────────────────────────────────────┘
                             │
                ┌────────────┴────────────┐
                ▼                         ▼
┌───────────────────────────┐ ┌───────────────────────────┐
│   Backend Instance 1      │ │   Backend Instance 2      │
│      (FastAPI)            │ │      (FastAPI)            │
│  ┌─────────────────────┐  │ │  ┌─────────────────────┐  │
│  │  Auth Middleware    │  │ │  │  Auth Middleware    │  │
│  ├─────────────────────┤  │ │  ├─────────────────────┤  │
│  │  Business Logic     │  │ │  │  Business Logic     │  │
│  ├─────────────────────┤  │ │  ├─────────────────────┤  │
│  │  Database Layer     │  │ │  │  Database Layer     │  │
│  └─────────────────────┘  │ │  └─────────────────────┘  │
└───────────────────────────┘ └───────────────────────────┘
                │                          │
                └────────────┬─────────────┘
                             ▼
          ┌──────────────────────────────────────┐
          │      PostgreSQL Database             │
          │  ┌────────────────────────────────┐  │
          │  │ Users, Students, Attendance,   │  │
          │  │ Projects, Internships, etc.    │  │
          │  └────────────────────────────────┘  │
          └──────────────────────────────────────┘
                             │
                ┌────────────┴────────────┐
                ▼                         ▼
┌───────────────────────────┐ ┌───────────────────────────┐
│      AWS S3 Bucket        │ │     External Services     │
│  ┌─────────────────────┐  │ │  ┌─────────────────────┐  │
│  │ Offer Letters       │  │ │  │ Email (SMTP)        │  │
│  │ Signed Offers       │  │ │  │ SMS (optional)      │  │
│  │ OD Letters          │  │ │  │ Monitoring/Logs     │  │
│  └─────────────────────┘  │ │  └─────────────────────┘  │
└───────────────────────────┘ └───────────────────────────┘
```

### 6.2 Technology Stack

#### Frontend
- **Framework**: Next.js 16.1.6 (App Router)
- **Language**: TypeScript 5.x
- **UI Library**: React 19.2.3
- **Styling**: Tailwind CSS 4.x
- **Icons**: Lucide React
- **PDF Generation**: jsPDF
- **HTTP Client**: Fetch API (native)
- **State Management**: React Context (for auth) + Local state
- **Form Handling**: Controlled components

#### Backend
- **Framework**: FastAPI 0.129.0
- **Language**: Python 3.11+
- **ASGI Server**: Uvicorn
- **ORM**: SQLAlchemy 2.x
- **Database**: PostgreSQL 14+
- **Database Driver**: psycopg2-binary
- **Authentication**: JWT (python-jose)
- **Password Hashing**: Passlib with bcrypt
- **File Storage**: AWS S3 (boto3)
- **PDF Generation**: ReportLab
- **Environment**: python-dotenv

#### Infrastructure
- **Database**: PostgreSQL (RDS or self-hosted)
- **File Storage**: AWS S3
- **Hosting**:
  - Frontend: Vercel / Netlify / AWS Amplify
  - Backend: AWS EC2 / Google Cloud Run / DigitalOcean
- **Load Balancer**: Nginx / AWS ALB
- **CDN**: CloudFront (optional for S3 assets)
- **Monitoring**: Sentry, CloudWatch, Datadog
- **CI/CD**: GitHub Actions / GitLab CI

### 6.3 Database Schema (Core Tables)

#### Users
```sql
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'admin',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
```

#### Departments
```sql
CREATE TABLE departments (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(10) UNIQUE NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);
```

#### Organizations
```sql
CREATE TABLE organizations (
    id SERIAL PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    code VARCHAR(10) UNIQUE NOT NULL,
    address TEXT,
    contact VARCHAR(20),
    created_at TIMESTAMP DEFAULT NOW()
);
```

#### Students
```sql
CREATE TABLE students (
    id SERIAL PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    regno VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20),
    password VARCHAR(255) NOT NULL,
    department_id INTEGER REFERENCES departments(id),
    organization_id INTEGER REFERENCES organizations(id),
    passout_year INTEGER,
    state VARCHAR(50) DEFAULT 'nil', -- nil, pending, assigned, bench, studying
    first_login BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX idx_students_regno ON students(regno);
CREATE INDEX idx_students_state ON students(state);
```

#### Projects
```sql
CREATE TABLE projects (
    id SERIAL PRIMARY KEY,
    name VARCHAR(200) UNIQUE NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX idx_projects_is_active ON projects(is_active);
```

#### Internships
```sql
CREATE TABLE internships (
    id SERIAL PRIMARY KEY,
    student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    stipend BOOLEAN DEFAULT FALSE,
    state VARCHAR(50) DEFAULT 'pending', -- pending, assigned, bench
    status VARCHAR(50) DEFAULT 'active', -- active, inactive
    offer_letter_url TEXT,
    signed_offer_url TEXT,
    od_letter_url TEXT,
    offer_generated_at TIMESTAMP,
    signed_offer_uploaded_at TIMESTAMP,
    activated_at TIMESTAMP,
    completed_at TIMESTAMP,
    extended_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    updated_by INTEGER REFERENCES users(id)
);
CREATE INDEX idx_internships_student_id ON internships(student_id);
CREATE INDEX idx_internships_project_id ON internships(project_id);
CREATE INDEX idx_internships_state ON internships(state);
CREATE INDEX idx_internships_status ON internships(status);
```

#### Attendance
```sql
CREATE TABLE attendance (
    id SERIAL PRIMARY KEY,
    student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    check_in TIME,
    check_out TIME,
    night_stay BOOLEAN DEFAULT FALSE,
    half_day BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(student_id, date)
);
CREATE INDEX idx_attendance_date ON attendance(date);
CREATE INDEX idx_attendance_student_date ON attendance(student_id, date);
```

### 6.4 API Design Principles

#### RESTful Conventions
- **Resources**: Nouns (students, projects, attendance)
- **HTTP Methods**: GET (read), POST (create), PUT (full update), PATCH (partial update), DELETE
- **Status Codes**:
  - 200 OK: Successful GET, PUT, PATCH
  - 201 Created: Successful POST
  - 204 No Content: Successful DELETE
  - 400 Bad Request: Validation errors
  - 401 Unauthorized: Missing/invalid token
  - 403 Forbidden: Insufficient permissions
  - 404 Not Found: Resource doesn't exist
  - 500 Internal Server Error: Unexpected errors

#### Request/Response Format
- **Content-Type**: application/json
- **Request Body**: JSON for POST/PUT/PATCH
- **Response Body**:
  ```json
  {
    "success": true,
    "data": {...},
    "message": "Operation successful"
  }
  ```
- **Error Response**:
  ```json
  {
    "success": false,
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Invalid input",
      "details": [...]
    }
  }
  ```

#### Authentication
- **Header**: `Authorization: Bearer <token>`
- **Token Payload**:
  ```json
  {
    "sub": "user_id or student_id",
    "role": "admin or student",
    "exp": 1234567890
  }
  ```

#### Pagination
- **Query Parameters**: `?page=1&limit=20`
- **Response**:
  ```json
  {
    "data": [...],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 150,
      "pages": 8
    }
  }
  ```

#### Filtering & Sorting
- **Query Parameters**: `?state=assigned&sort=name&order=asc`

### 6.5 Security Implementation

#### Password Storage
- Algorithm: bcrypt
- Cost factor: 12
- Salt: Auto-generated per password

#### JWT Configuration
- Algorithm: HS256
- Secret Key: 256-bit random string (environment variable)
- Token Expiration: 24 hours
- Claims: sub (user ID), role, exp (expiration)

#### CORS Configuration
- Allowed Origins: Frontend domains (whitelist)
- Allowed Methods: GET, POST, PUT, PATCH, DELETE
- Allowed Headers: Authorization, Content-Type
- Credentials: true (for cookies, if used)

#### S3 Bucket Policy
- Private bucket (no public access)
- IAM user with limited permissions (upload, generate presigned URLs)
- Presigned URL expiration: 1 hour
- Folder-level access control

---

## 7. Data Migration & Seeding

### 7.1 Initial Data

#### Organizations (Seed Data)
```json
[
  {"name": "Sairam Institute of Technology", "code": "SIT"},
  {"name": "Sairam Engineering College", "code": "SEC"}
]
```

#### Departments (Seed Data)
```json
[
  {"name": "Computer Science", "code": "CS"},
  {"name": "Artificial Intelligence", "code": "AI"},
  {"name": "Cyber Security", "code": "SC"},
  {"name": "Information Technology", "code": "IT"},
  {"name": "Computer Science and Business Systems", "code": "CB"},
  {"name": "Aids and Machine Learning", "code": "AM"},
  {"name": "Computer Science and Business Analytics", "code": "CJ"},
  {"name": "Mechanical Engineering", "code": "ME"},
  {"name": "Mechatronics", "code": "MU"},
  {"name": "Electrical and Electronics Engineering", "code": "EE"},
  {"name": "Electronics and Communication Engineering", "code": "EC"},
  {"name": "Electronics and Instrumentation Engineering", "code": "EI"},
  {"name": "Instrumentation and Control Engineering", "code": "IC"},
  {"name": "Civil Engineering", "code": "CE"},
  {"name": "Production Engineering", "code": "PR"}
]
```

#### Admin User (Default)
```json
{
  "email": "admin@sairamtap.edu.in",
  "password": "Admin@123" // Should be changed on first login
}
```

### 7.2 Migration Strategy
- Use Alembic (SQLAlchemy migration tool) for database versioning
- Migration scripts for each schema change
- Rollback capability for failed migrations
- Test migrations on staging before production

---

## 8. Testing Strategy

### 8.1 Unit Testing

#### Backend (Python)
- **Framework**: pytest
- **Coverage Target**: > 80%
- **Test Cases**:
  - Authentication logic (token generation, validation)
  - Password hashing and verification
  - Enrollment ID parsing
  - State transition validations
  - Date range validations

#### Frontend (TypeScript)
- **Framework**: Jest + React Testing Library
- **Coverage Target**: > 70%
- **Test Cases**:
  - Component rendering
  - Form validation
  - State management
  - API call mocking

### 8.2 Integration Testing

- **API Endpoints**: Test with real database (separate test DB)
- **Test Cases**:
  - CRUD operations for all entities
  - Authentication flow (login, token verification)
  - File upload to S3 (mock S3 or test bucket)
  - Cascading deletes

### 8.3 End-to-End (E2E) Testing

- **Framework**: Playwright or Cypress
- **Test Cases**:
  - Admin login → Create student → Assign project → Mark attendance
  - Student login → Upload signed offer → View attendance
  - Barcode scanning workflow (mock scanner input)

### 8.4 Manual Testing

- **User Acceptance Testing (UAT)**: Conduct with actual users (admins, students)
- **Cross-browser Testing**: Test on Chrome, Firefox, Safari, Edge
- **Mobile Testing**: Test on iOS and Android devices
- **Accessibility Testing**: Use screen reader (NVDA, JAWS), keyboard navigation

### 8.5 Performance Testing

- **Load Testing**: Simulate 200 concurrent users (Apache JMeter)
- **Stress Testing**: Push system beyond capacity to identify breaking point
- **Database Query Performance**: Use EXPLAIN ANALYZE to optimize slow queries

---

## 9. Deployment Plan

### 9.1 Environment Setup

#### Development
- Local development servers (Next.js dev, Uvicorn)
- Local PostgreSQL database
- Environment variables: `.env.local`

#### Staging
- Deployed on cloud platform (AWS, GCP, Azure)
- Staging database (copy of production structure, synthetic data)
- Environment variables: Secure parameter store
- Accessible only to internal team

#### Production
- Production-ready configuration
- Production database with backups
- SSL certificate
- Environment variables: Secure parameter store
- Monitoring and alerting enabled

### 9.2 Deployment Process

#### Backend (FastAPI)
1. Run linting and tests
2. Build Docker image (optional)
3. Deploy to server (EC2, Cloud Run, etc.)
4. Run database migrations
5. Restart application server
6. Health check verification

#### Frontend (Next.js)
1. Run linting and tests
2. Build production bundle (`next build`)
3. Deploy to Vercel/Netlify (automatic) or serve via Nginx
4. Cache invalidation (if using CDN)
5. Verify deployment

### 9.3 CI/CD Pipeline

**GitHub Actions Workflow:**
```yaml
on:
  push:
    branches: [main, develop]

jobs:
  backend-test:
    runs-on: ubuntu-latest
    steps:
      - Checkout code
      - Setup Python
      - Install dependencies
      - Run pytest

  frontend-test:
    runs-on: ubuntu-latest
    steps:
      - Checkout code
      - Setup Node.js
      - Install dependencies
      - Run Jest tests

  deploy-staging:
    needs: [backend-test, frontend-test]
    if: branch == 'develop'
    steps:
      - Deploy backend to staging
      - Deploy frontend to staging

  deploy-production:
    needs: [backend-test, frontend-test]
    if: branch == 'main'
    steps:
      - Deploy backend to production
      - Deploy frontend to production
      - Run smoke tests
```

### 9.4 Rollback Strategy

- **Blue-Green Deployment**: Maintain two production environments, switch traffic instantly
- **Canary Deployment**: Gradually roll out to small percentage of users
- **Database Migrations**: Test rollback scripts before deployment
- **Backup Restoration**: If critical failure, restore from latest backup

---

## 10. Maintenance & Support

### 10.1 Monitoring

#### Application Monitoring
- **Uptime Monitoring**: Pingdom, UptimeRobot (5-minute checks)
- **APM**: Datadog or New Relic for performance metrics
- **Error Tracking**: Sentry for frontend and backend errors
- **Metrics Dashboard**: Grafana for custom metrics

#### Alerts
- **Critical**: System down, database connection failure, high error rate
- **Warning**: High CPU/memory usage, slow API responses, low disk space
- **Info**: Daily summary, backup completion

### 10.2 Logging

- **Log Levels**: DEBUG (dev), INFO (staging), WARNING/ERROR (prod)
- **Log Format**: JSON structured logs
- **Log Storage**: CloudWatch Logs, ELK Stack, or Loki
- **Log Retention**: 90 days for application logs, 1 year for audit logs
- **Log Analysis**: Kibana or CloudWatch Insights

### 10.3 Backup & Disaster Recovery

#### Database Backups
- **Frequency**: Daily automated backups at 2 AM
- **Retention**: 30 daily, 12 monthly
- **Storage**: AWS S3 with versioning
- **Testing**: Monthly restore test

#### File Backups (S3)
- **Versioning**: Enabled on S3 bucket
- **Retention**: Keep all versions for 1 year
- **Cross-Region Replication**: Optional for critical data

#### Disaster Recovery Plan
- **RTO**: 4 hours (Recovery Time Objective)
- **RPO**: 24 hours (Recovery Point Objective)
- **Procedure**:
  1. Assess impact and notify stakeholders
  2. Restore latest database backup
  3. Restore application from git repository
  4. Verify data integrity
  5. Resume operations
  6. Post-mortem and documentation

### 10.4 Maintenance Windows

- **Scheduled Maintenance**: Every Sunday 2-4 AM (minimal traffic)
- **Notification**: Email/SMS to admins 48 hours in advance
- **Maintenance Banner**: Display on application during maintenance

---

## 11. Future Enhancements (Out of Scope for V1)

### 11.1 Short-Term (Next 6 Months)

#### Email Notifications
- Send email on internship activation
- Attendance reminders
- Document upload reminders
- Weekly summary to admins

#### SMS Notifications
- Attendance alerts to students
- Important announcements

#### Reports & Export
- Attendance report by date range (PDF/Excel)
- Student-wise internship summary
- Project-wise performance report
- Department-wise analytics

#### Advanced Analytics
- Predictive analytics (identify at-risk students)
- Completion rate trends over time
- Heatmap for attendance patterns

#### Mobile Application
- Native iOS/Android app for students
- Push notifications
- Offline attendance viewing

### 11.2 Long-Term (12+ Months)

#### Certificate Generation
- Auto-generate completion certificates
- Digital signatures
- Blockchain-based verification (optional)

#### Skills & Assessments
- Track skills learned during internship
- Periodic assessments and quizzes
- Skill-based recommendations

#### Integration with LMS
- Sync with college Learning Management System
- Grade integration
- Credit tracking

#### Multi-Tenancy
- Support multiple institutions
- White-label deployment
- Separate databases per tenant

#### AI-Powered Features
- Chatbot for student queries
- Recommendation engine for project assignments
- Anomaly detection in attendance

---

## 12. Success Criteria & KPIs

### 12.1 Launch Criteria
- [ ] All P0 features implemented and tested
- [ ] Security audit passed
- [ ] Performance benchmarks met
- [ ] UAT sign-off from 5 admins and 20 students
- [ ] Documentation complete (user guides, API docs)
- [ ] Training sessions conducted for admins

### 12.2 Post-Launch KPIs (3 Months)

#### Adoption Metrics
- **Target**: 90% of eligible students registered
- **Target**: 100% of active internships tracked in system
- **Target**: 80% of attendance marked via barcode scanning

#### Efficiency Metrics
- **Target**: 70% reduction in time spent on manual attendance
- **Target**: 90% reduction in time for offer letter generation
- **Target**: 50% reduction in admin queries (self-service via portal)

#### Quality Metrics
- **Target**: < 1% data entry errors
- **Target**: 99% attendance accuracy
- **Target**: < 5 critical bugs per month

#### User Satisfaction
- **Target**: Net Promoter Score (NPS) > 50
- **Target**: User satisfaction > 4.5/5
- **Target**: < 10% churn (students not using portal)

---

## 13. Risks & Mitigation

### 13.1 Technical Risks

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Database corruption | High | Low | Daily backups, replication |
| S3 service outage | Medium | Low | Fallback to local storage temporarily, queue uploads |
| Performance degradation at scale | High | Medium | Load testing, horizontal scaling, query optimization |
| Security breach | Critical | Low | Regular security audits, penetration testing, OWASP compliance |

### 13.2 Business Risks

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Low user adoption | High | Medium | Comprehensive training, user-friendly UI, incentives |
| Resistance to change | Medium | High | Change management, stakeholder buy-in, pilot program |
| Inaccurate data migration | High | Medium | Migration testing, data validation, rollback plan |
| Scope creep | Medium | High | Clear requirements, change control process, prioritization |

---

## 14. Assumptions & Dependencies

### 14.1 Assumptions
- Users have stable internet connection (minimal bandwidth: 1 Mbps)
- Admins have basic computer literacy
- Students have access to smartphones or computers
- College provides barcode scanner hardware
- AWS S3 account and budget available
- PostgreSQL hosting available

### 14.2 Dependencies
- **External Services**: AWS S3 for file storage
- **Hardware**: Barcode scanners for attendance
- **Infrastructure**: Cloud hosting (AWS/GCP/Azure)
- **Third-Party Libraries**: Maintained and compatible versions
- **College IT Support**: For deployment and infrastructure setup

---

## 15. Open Questions

1. **Notification Preferences**: Should we implement email/SMS notifications in V1? (Currently out of scope)
2. **Data Retention**: How long should we keep completed internship data? (Proposed: 5 years)
3. **Offline Mode**: Do we need offline functionality for the student app? (Proposed: V2)
4. **Multi-Organization Support**: Should one instance support multiple colleges, or separate deployments? (Proposed: Separate for now)
5. **Audit Logs**: What level of detail is required for compliance? (Proposed: Log all state changes, document uploads, password resets)

---

## 16. Glossary

- **STIC**: Student Incubation Center at Sri Sairam Institute of Technology
- **OD Letter**: On Duty letter, indicating student is studying and not interning
- **Footprint**: Total number of students participating in internships
- **Bench**: Status for students who have completed their internship
- **Stipend**: Monthly allowance paid to interns (if applicable)
- **Presigned URL**: Time-limited URL generated by S3 for secure file access
- **JWT**: JSON Web Token, used for authentication
- **RBAC**: Role-Based Access Control
- **APM**: Application Performance Monitoring
- **UAT**: User Acceptance Testing
- **RTO**: Recovery Time Objective
- **RPO**: Recovery Point Objective

---

## 17. Appendices

### Appendix A: API Endpoint Summary

Refer to Section 3 (Product Features) for detailed endpoint specifications.

### Appendix B: Database ERD

```
[Students] 1──N [Internships] N──1 [Projects]
     │                 │
     │                 │
   [Departments]    [Attendance]
     │
   [Organizations]
```

### Appendix C: User Stories

**Admin User Stories:**
1. As an admin, I want to add students individually or in bulk so that I can onboard efficiently.
2. As an admin, I want to mark attendance quickly using barcode scanning so that I save time.
3. As an admin, I want to generate offer letters automatically so that I reduce manual work.
4. As an admin, I want to view analytics on the dashboard so that I can make data-driven decisions.

**Student User Stories:**
1. As a student, I want to view my internship details so that I know my project and timeline.
2. As a student, I want to upload my signed offer letter so that my internship can be activated.
3. As a student, I want to track my attendance so that I know my presence record.
4. As a student, I want to change my password so that I can secure my account.

### Appendix D: Wireframes

_[Wireframes would be inserted here in a real PRD, showing key screens like Dashboard, Student List, Attendance Marking, Student Portal, etc.]_

---

**Document Version History:**

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-03-16 | AI Assistant | Initial PRD creation |

---

**Approval Signatures:**

| Role | Name | Signature | Date |
|------|------|-----------|------|
| Product Owner | __________ | __________ | ___/___/___ |
| Engineering Lead | __________ | __________ | ___/___/___ |
| Design Lead | __________ | __________ | ___/___/___ |
| QA Lead | __________ | __________ | ___/___/___ |

---

**End of Product Requirements Document**

const http = require('http');

// The API is served by the Next.js app under /api (override the port with APP_PORT).
const APP_PORT = Number(process.env.APP_PORT || 3000);
const API_PREFIX = '/api';

function request(method, path, data = null, token = null) {
  return new Promise((resolve, reject) => {
    const postData = data ? JSON.stringify(data) : '';
    const headers = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    if (data) {
      headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = http.request(
      {
        hostname: 'localhost',
        port: APP_PORT,
        path: `${API_PREFIX}${path}`,
        method,
        headers,
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          let parsed;
          try {
            parsed = JSON.parse(body);
          } catch {
            parsed = body;
          }
          resolve({ status: res.statusCode, data: parsed });
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (postData) req.write(postData);
    req.end();
  });
}

async function runTests() {
  console.log('=== Starting E2E API Verification ===\n');
  let testsPassed = 0;
  let testsFailed = 0;

  function assert(condition, testName, extraInfo = '') {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      testsPassed++;
    } else {
      console.error(`[FAIL] ${testName} - ${extraInfo}`);
      testsFailed++;
    }
  }

  try {
    // 1. Health check
    const health = await request('GET', '/health');
    assert(health.status === 200 && health.data.status === 'ok', 'Health Check Endpoint');

    // 2. Admin Login
    const adminLogin = await request('POST', '/login', {
      identifier: 'admin@stic.edu.in',
      password: 'admin',
    });
    assert(adminLogin.status === 200 && adminLogin.data.access_token, 'Admin Login');
    const adminToken = adminLogin.data.access_token;

    // 3. Token Verify
    const verify = await request('GET', '/auth/verify', null, adminToken);
    assert(verify.status === 200 && verify.data.valid === true, 'Admin Token Verification');

    // 4. Departments & Organizations
    const depts = await request('GET', '/departments', null, adminToken);
    assert(depts.status === 200 && Array.isArray(depts.data) && depts.data.length > 0, 'List Departments');

    const orgs = await request('GET', '/organizations', null, adminToken);
    assert(orgs.status === 200 && Array.isArray(orgs.data) && orgs.data.length > 0, 'List Organizations');

    // 5. Projects CRUD
    const projList = await request('GET', '/projects', null, adminToken);
    assert(projList.status === 200 && Array.isArray(projList.data), 'List Projects');

    const newProj = await request('POST', '/projects', {
      project_name: 'Test Automation Project',
      project_status: true,
      des: 'Automated test description',
    }, adminToken);
    assert(newProj.status === 200 && newProj.data.id, 'Create Project');
    const testProjId = newProj.data.id;

    const updateProj = await request('PUT', `/projects/${testProjId}`, {
      project_name: 'Updated Test Automation Project',
      project_status: true,
    }, adminToken);
    assert(updateProj.status === 200 && updateProj.data.project_name === 'Updated Test Automation Project', 'Update Project');

    // 6. Mentors CRUD & Reset Password
    const mentorList = await request('GET', '/mentors', null, adminToken);
    assert(mentorList.status === 200 && Array.isArray(mentorList.data), 'List Mentors');

    const newMentor = await request('POST', '/mentors', {
      name: 'Prof. Test Mentor',
      email: `testmentor_${Date.now()}@stic.edu.in`,
      phone: '9876543210',
    }, adminToken);
    assert(newMentor.status === 201 && newMentor.data.id, 'Create Mentor');
    const testMentorId = newMentor.data.id;

    const updateMentor = await request('PUT', `/mentors/${testMentorId}`, {
      name: 'Prof. Updated Test Mentor',
    }, adminToken);
    assert(updateMentor.status === 200 && updateMentor.data.name === 'Prof. Updated Test Mentor', 'Update Mentor');

    const resetMentorPwd = await request('POST', `/mentors/${testMentorId}/reset-password`, {}, adminToken);
    assert(resetMentorPwd.status === 200, 'Reset Mentor Password');

    // 7. Students CRUD & Reset Password
    const studentsList = await request('GET', '/students/active/internships', null, adminToken);
    assert(studentsList.status === 200 && Array.isArray(studentsList.data), 'List Students with Internships');

    const testStudentIdNo = `TST${Date.now().toString().slice(-6)}`;
    const newStudent = await request('POST', '/students', {
      name: 'Automation Test Student',
      idno: testStudentIdNo,
      email: `${testStudentIdNo.toLowerCase()}@stic.edu.in`,
      phone: '9123456780',
      deptid: depts.data[0].id,
      collegename: orgs.data[0].id,
      project_id: testProjId,
      stipend: true,
      start_date: '2026-01-01',
      end_date: '2026-06-30',
    }, adminToken);
    assert(newStudent.status === 201 && newStudent.data.id, 'Create Student with Internship');
    const testStudentUserId = newStudent.data.id;

    const getStudent = await request('GET', `/students/${testStudentUserId}/with-internship`, null, adminToken);
    assert(getStudent.status === 200 && getStudent.data.name === 'Automation Test Student', 'Get Student Detail');

    const updateStudent = await request('PUT', `/students/${testStudentUserId}/with-internship`, {
      name: 'Updated Automation Test Student',
      phone: '9999888877',
    }, adminToken);
    assert(updateStudent.status === 200 && updateStudent.data.name === 'Updated Automation Test Student', 'Update Student');

    const searchRes = await request('GET', `/students/search?q=${encodeURIComponent(testStudentIdNo)}`, null, adminToken);
    assert(searchRes.status === 200 && Array.isArray(searchRes.data) && searchRes.data.length > 0, 'Search Students');

    const resetStudentPwd = await request('POST', `/students/${testStudentUserId}/reset-password`, {}, adminToken);
    assert(resetStudentPwd.status === 200, 'Reset Student Password');

    // 8. Internships CRUD
    const internshipsList = await request('GET', '/internships', null, adminToken);
    assert(internshipsList.status === 200 && Array.isArray(internshipsList.data), 'List Internships');

    const studentInternships = await request('GET', `/students/${testStudentUserId}/internships`, null, adminToken);
    assert(studentInternships.status === 200 && Array.isArray(studentInternships.data), 'Get Student Internships');
    const testInternshipId = studentInternships.data[0]?.id;

    if (testInternshipId) {
      const activateInternship = await request('PATCH', `/internships/${testInternshipId}/activate`, {}, adminToken);
      assert(activateInternship.status === 200, 'Activate Internship to Ongoing');

      const extendInternship = await request('PUT', `/internships/${testInternshipId}/extend`, {
        end_date: '2026-08-31',
      }, adminToken);
      assert(extendInternship.status === 200, 'Extend Internship End Date');
    }

    // 9. Attendance
    const todayStr = new Date().toISOString().split('T')[0];
    const saveAtt = await request('POST', '/attendance/bulk', {
      attendance: [
        {
          student_id: testStudentUserId,
          date: todayStr,
          isPresent: true,
          isNightStay: false,
          isHalfDay: false,
        },
      ],
    }, adminToken);
    assert(saveAtt.status === 200, 'Save Bulk Attendance');

    const getAttDate = await request('GET', `/attendance/date/${todayStr}`, null, adminToken);
    assert(getAttDate.status === 200 && Array.isArray(getAttDate.data), 'Get Attendance By Date');

    const getStudentAtt = await request('GET', `/students/${testStudentUserId}/attendance`, null, adminToken);
    assert(getStudentAtt.status === 200 && Array.isArray(getStudentAtt.data), 'Get Attendance By Student');

    // 10. Student Portal Login & Profile
    const studentLogin = await request('POST', '/student/login', {
      regno: testStudentIdNo,
      password: testStudentIdNo,
    });
    assert(studentLogin.status === 200 && studentLogin.data.access_token, 'Student Portal Login');
    const studentToken = studentLogin.data.access_token;

    const studentProfile = await request('GET', '/student/portal', null, studentToken);
    assert(studentProfile.status === 200 && studentProfile.data.regno === testStudentIdNo, 'Student Portal Profile');

    const studentPortalAtt = await request('GET', '/student/portal/attendance', null, studentToken);
    assert(studentPortalAtt.status === 200, 'Student Portal Attendance');

    const updatePhone = await request('PUT', '/student/portal/phone', { phone: '9988776655' }, studentToken);
    assert(updatePhone.status === 200 && updatePhone.data.phone === '9988776655', 'Student Portal Update Phone');

    // Cleanup test data
    await request('DELETE', `/students/${testStudentUserId}`, null, adminToken);
    await request('DELETE', `/mentors/${testMentorId}`, null, adminToken);
    await request('DELETE', `/projects/${testProjId}`, null, adminToken);
    console.log('[INFO] Test cleanup completed.');

  } catch (e) {
    console.error('Test Execution Error:', e);
    testsFailed++;
  }

  console.log(`\n=== Verification Results: ${testsPassed} PASSED, ${testsFailed} FAILED ===`);
}

runTests();

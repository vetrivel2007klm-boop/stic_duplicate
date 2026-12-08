import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

// Run with `npx prisma db seed`. Idempotent: safe to run against an existing database.
const prisma = new PrismaClient();

async function seed() {
  console.log('Seeding initial database content...');

  // 1. Seed Admin User
  const adminEmail = 'admin@stic.edu.in';
  let adminUser = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!adminUser) {
    const adminPasswordHash = await bcrypt.hash('admin', 10);
    adminUser = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash: adminPasswordHash,
        role: 'ADMIN',
        isFirstLogin: false,
      },
    });
    console.log('Created Admin account: admin@stic.edu.in / admin');
  }

  // 2. Seed all institutional departments
  const depts = [
    'Civil Engineering',
    'Computer Science & Engineering',
    'Electrical and Electronics Engineering',
    'Electronics & Communication Engineering',
    'Electronics and Instrumentation Engineering',
    'Mechanical Engineering',
    'Mechatronics Engineering',
    'Computer and Communication Engineering',
    'Computer Science and Engineering (Artificial Intelligence and Machine Learning)',
    'Computer Science and Engineering (Cyber Security)',
    'Computer Science and Engineering (Internet of Things)',
    'Information Technology',
    'Artificial Intelligence & Data Science',
    'Computer Science and Business Systems (B.Tech)',
    'Big Data Analytics (M.E.)',
    'CAD/CAM Engineering (M.E.)',
    'Communication Systems (M.E.)',
    'Computer Science and Engineering (M.E.)',
    'Power Electronics and Drives (M.E.)',
    'Industrial Safety Engineering (M.E.)',
    'Embedded System Technologies (M.E.)',
    'Computer Science and Engineering With Specialization in Networks (M.E.)',
    'Defence Technology (M.E.)',
    'Master of Business Administration (MBA)',
    'Computer Science and Engineering (5 Years Integrated)',
    'Integrated & Postgraduate Programs (M.E. / M.Tech)',
    'Foundational Engineering Department',
  ];
  const deptMap: Record<string, string> = {};
  for (const name of depts) {
    const dept = await prisma.department.upsert({
      where: { deptName: name },
      update: {},
      create: { deptName: name },
    });
    deptMap[name] = dept.id;
  }

  // 3. Seed Colleges
  const colleges = [
    'Sri Sairam Institute of Technology',
    'Sri Sairam Engineering College',
  ];
  const collegeMap: Record<string, string> = {};
  for (const name of colleges) {
    const col = await prisma.college.upsert({
      where: { collegeName: name },
      update: {},
      create: { collegeName: name },
    });
    collegeMap[name] = col.id;
  }

  // 4. Seed Mentor
  const mentorEmail = 'mentor@stic.edu.in';
  let mentorUser = await prisma.user.findUnique({ where: { email: mentorEmail } });
  if (!mentorUser) {
    const mentorHash = await bcrypt.hash('mentor123', 10);
    mentorUser = await prisma.user.create({
      data: {
        email: mentorEmail,
        passwordHash: mentorHash,
        role: 'MENTOR',
        isFirstLogin: false,
      },
    });
    await prisma.mentor.create({
      data: {
        userId: mentorUser.id,
        name: 'Dr. Ramesh K',
        email: mentorEmail,
        phone: '9876543210',
      },
    });
    console.log('Created Mentor account: mentor@stic.edu.in');
  }

  // Night-stay token desk login: can only use the food token module.
  const tokenEmail = 'tokens@stic.edu.in';
  if (!(await prisma.user.findUnique({ where: { email: tokenEmail } }))) {
    await prisma.user.create({
      data: {
        email: tokenEmail,
        passwordHash: await bcrypt.hash(process.env.TOKEN_DESK_PASSWORD || 'tokens123', 10),
        role: 'TOKEN',
        isFirstLogin: false,
      },
    });
    console.log('Created Token Desk account: tokens@stic.edu.in');
  }

  // Shared counter login: issues and prints tokens, nothing else.
  const counterEmail = 'counter@stic.edu.in';
  if (!(await prisma.user.findUnique({ where: { email: counterEmail } }))) {
    await prisma.user.create({
      data: {
        email: counterEmail,
        passwordHash: await bcrypt.hash(process.env.COUNTER_PASSWORD || 'counter123', 10),
        role: 'COUNTER',
        isFirstLogin: false,
      },
    });
    console.log('Created Counter account: counter@stic.edu.in');
  }

  // 5. Seed projects used by the demo student records.
  const demoProjects = [
    {
      name: 'AI Smart Campus System',
      des: 'Developing an automated campus management and monitoring solution.',
    },
    {
      name: 'Student Wellness Tracker',
      des: 'Building a student wellbeing and activity tracking platform.',
    },
    {
      name: 'Green Energy Dashboard',
      des: 'Visualising campus energy use and sustainability metrics.',
    },
  ];
  const projectMap: Record<string, string> = {};
  for (const demoProject of demoProjects) {
    let project = await prisma.project.findFirst({ where: { name: demoProject.name } });
    if (!project) {
      project = await prisma.project.create({
        data: { ...demoProject, status: 'ONGOING' },
      });
    }
    projectMap[demoProject.name] = project.id;
  }

  if (process.env.SEED_DEMO_STUDENTS !== 'true') {
    console.log('Skipping demo student records (set SEED_DEMO_STUDENTS=true to include them).');
    console.log('Database seeding finished.');
    return;
  }

  // 6. Seed ten complete, repeatable demo student records for the mentor portal.
  const demoStudents = [
    { name: 'Aravind Swamy', regNo: 'SEC24SC030', email: 'student@stic.edu.in', phone: '9123456789', department: 'Computer Science & Engineering', college: 'Sri Sairam Institute of Technology', project: 'AI Smart Campus System', internshipStatus: 'ONGOING', startDate: '2026-07-01', endDate: '2026-12-15', stipend: true },
    { name: 'Divya R', regNo: 'SEC24EC014', email: 'divya.r@stic.edu.in', phone: '9876543210', department: 'Electronics & Communication Engineering', college: 'Sri Sairam Engineering College', project: 'Student Wellness Tracker', internshipStatus: 'ONGOING', startDate: '2026-06-15', endDate: '2026-11-30', stipend: false },
    { name: 'Karthik S', regNo: 'SEC24IT022', email: 'karthik.s@stic.edu.in', phone: '9789012345', department: 'Information Technology', college: 'Sri Sairam Institute of Technology', project: 'Green Energy Dashboard', internshipStatus: 'ONGOING', startDate: '2026-06-15', endDate: '2026-11-30', stipend: true },
    { name: 'Meena Priya', regNo: 'SEC24AD009', email: 'meena.priya@stic.edu.in', phone: '9567890123', department: 'Artificial Intelligence & Data Science', college: 'Sri Sairam Institute of Technology', project: 'AI Smart Campus System', internshipStatus: 'ONGOING', startDate: '2026-05-20', endDate: '2026-10-31', stipend: true },
    { name: 'Pranav M', regNo: 'SEC24SC041', email: 'pranav.m@stic.edu.in', phone: '9345678901', department: 'Computer Science & Engineering', college: 'Sri Sairam Engineering College', project: 'Student Wellness Tracker', internshipStatus: 'ONGOING', startDate: '2026-07-10', endDate: '2026-12-31', stipend: false },
    { name: 'Nithya K', regNo: 'SEC24EC027', email: 'nithya.k@stic.edu.in', phone: '9234567890', department: 'Electronics & Communication Engineering', college: 'Sri Sairam Institute of Technology', project: 'Green Energy Dashboard', internshipStatus: 'ONGOING', startDate: '2026-04-10', endDate: '2026-09-30', stipend: true },
    { name: 'Sanjay V', regNo: 'SEC24IT035', email: 'sanjay.v@stic.edu.in', phone: '9123456780', department: 'Information Technology', college: 'Sri Sairam Engineering College', project: 'Green Energy Dashboard', internshipStatus: 'ONGOING', startDate: '2026-06-20', endDate: '2026-11-30', stipend: false },
    { name: 'Vaishnavi P', regNo: 'SEC24AD018', email: 'vaishnavi.p@stic.edu.in', phone: '9012345678', department: 'Artificial Intelligence & Data Science', college: 'Sri Sairam Institute of Technology', project: 'AI Smart Campus System', internshipStatus: 'COMPELETED', startDate: '2026-01-05', endDate: '2026-06-05', stipend: true },
    { name: 'Hariharan G', regNo: 'SEC24SC052', email: 'hariharan.g@stic.edu.in', phone: '9988776655', department: 'Computer Science & Engineering', college: 'Sri Sairam Engineering College', project: 'Green Energy Dashboard', internshipStatus: 'ONGOING', startDate: '2026-07-10', endDate: '2026-12-31', stipend: false },
    { name: 'Keerthana S', regNo: 'SEC24EC039', email: 'keerthana.s@stic.edu.in', phone: '9898989898', department: 'Electronics & Communication Engineering', college: 'Sri Sairam Institute of Technology', project: 'Student Wellness Tracker', internshipStatus: 'ONGOING', startDate: '2026-06-25', endDate: '2026-12-20', stipend: true },
  ] as const;

  for (const demoStudent of demoStudents) {
    const passwordHash = await bcrypt.hash(demoStudent.regNo, 10);
    const user = await prisma.user.upsert({
      where: { email: demoStudent.email },
      update: { role: 'STUDENT' },
      create: {
        email: demoStudent.email,
        passwordHash,
        role: 'STUDENT',
        isFirstLogin: true,
      },
    });

    await prisma.student.upsert({
      where: { regNo: demoStudent.regNo },
      update: {
        userId: user.id,
        name: demoStudent.name,
        idNo: demoStudent.regNo,
        phone: demoStudent.phone,
        deptId: deptMap[demoStudent.department],
        clgId: collegeMap[demoStudent.college],
        status: 'ACTIVE',
      },
      create: {
        userId: user.id,
        name: demoStudent.name,
        regNo: demoStudent.regNo,
        idNo: demoStudent.regNo,
        phone: demoStudent.phone,
        deptId: deptMap[demoStudent.department],
        clgId: collegeMap[demoStudent.college],
        status: 'ACTIVE',
      },
    });

    if (demoStudent.project && demoStudent.internshipStatus && demoStudent.startDate && demoStudent.endDate) {
      const existingInternship = await prisma.internship.findFirst({
        where: { stuId: user.id, projectId: projectMap[demoStudent.project] },
      });
      if (existingInternship) {
        await prisma.internship.update({
          where: { id: existingInternship.id },
          data: {
            stipend: demoStudent.stipend,
            startDate: new Date(demoStudent.startDate),
            endDate: new Date(demoStudent.endDate),
            status: demoStudent.internshipStatus,
          },
        });
      } else {
        await prisma.internship.create({
          data: {
            stuId: user.id,
            projectId: projectMap[demoStudent.project],
            stipend: demoStudent.stipend,
            startDate: new Date(demoStudent.startDate),
            endDate: new Date(demoStudent.endDate),
            status: demoStudent.internshipStatus,
          },
        });
      }

      await prisma.attendance.deleteMany({ where: { studentId: user.id } });

      // Record the 15 most recent working days. One planned absence produces
      // a believable 93% attendance rate for every demo student.
      const lastRecordedDate = new Date(
        Math.min(new Date(demoStudent.endDate).getTime(), new Date('2026-08-19').getTime())
      );
      const firstInternshipDate = new Date(demoStudent.startDate);
      const attendanceDates: Date[] = [];
      for (
        const date = new Date(lastRecordedDate);
        date >= firstInternshipDate && attendanceDates.length < 15;
        date.setDate(date.getDate() - 1)
      ) {
        if (date.getDay() !== 0 && date.getDay() !== 6) {
          attendanceDates.push(new Date(date));
        }
      }

      for (const [index, date] of attendanceDates.entries()) {
        await prisma.attendance.upsert({
          where: { studentId_date: { studentId: user.id, date } },
          update: { status: index !== 10 },
          create: { studentId: user.id, date, status: index !== 10 },
        });
      }
    }
  }

  // Keep a small, deterministic mentor workload for the demo mentor without
  // changing any assignment an administrator has already made.
  const demoMentor = await prisma.mentor.findUnique({ where: { email: mentorEmail } });
  if (demoMentor) {
    const demoAssignmentRegNos = ['SEC24SC030', 'SEC24EC014', 'SEC24IT022'];
    await prisma.student.updateMany({
      where: { regNo: { in: demoAssignmentRegNos }, mentorId: null },
      data: { mentorId: demoMentor.mid },
    });
  }

  console.log('Created or updated 10 demo student accounts. Each uses its registration number as the password.');

  console.log('Database seeding finished.');
}

seed()
  .catch((e) => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

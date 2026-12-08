// Checks the night-stay food token module against the running app (default http://localhost:3001; set APP_PORT).
// Uses dates in the far future so real days are never touched, and removes what it creates when it finishes.
// Needs the logins: admin, tokens (token desk) and counter. A mentor login is optional (one extra access check).
const PORT = Number(process.env.APP_PORT || 3001);
const BASE = `http://localhost:${PORT}/api`;
const LOGINS = {
  admin: ["admin@stic.edu.in", process.env.ADMIN_PASSWORD || "admin"],
  tokens: ["tokens@stic.edu.in", process.env.TOKEN_DESK_PASSWORD || "tokens123"],
  counter: ["counter@stic.edu.in", process.env.COUNTER_PASSWORD || "counter123"],
  mentor: ["mentor@stic.edu.in", process.env.MENTOR_PASSWORD || "mentor123"],
};

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`);
  if (!ok) failures++;
}

async function http(method, path, token, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

const rpc = async (token, fn, ...args) => {
  const r = await http("POST", `/tokens/rpc/${fn}`, token, { args });
  return { status: r.status, result: r.data && r.data.result, detail: r.data && r.data.detail };
};

async function login(who) {
  const [email, password] = LOGINS[who];
  const r = await http("POST", "/login", null, { email, password });
  if (r.status !== 200) throw new Error(`Could not log in as ${who} (HTTP ${r.status}). Has the database been seeded?`);
  return r.data.access_token;
}

const pad = (n) => String(n).padStart(2, "0");
function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

(async () => {
  const [admin, tokens, counter] = await Promise.all(["admin", "tokens", "counter"].map(login));
  const mentor = await login("mentor").catch(() => null);
  const stamp = Date.now();
  const day = `2098-${pad(1 + (stamp % 12))}-${pad(1 + (Math.floor(stamp / 12) % 27))}`; // night of the list
  const next = addDays(day, 1); // morning after: breakfast + lunch
  const STUDENT = `TST${String(stamp).slice(-8)}A`;
  const OTHER = `TST${String(stamp).slice(-8)}B`;
  let internId = null;

  // ---- Access control
  check("no token is rejected", (await rpc(null, "getStudents")).status === 401);
  if (mentor) check("mentor cannot use the food token module", (await rpc(mentor, "getStudents")).status === 403);
  else console.log("SKIP  mentor access check (no mentor login exists)");
  check("counter login cannot list members", (await rpc(counter, "getStudents")).status === 403);
  check("counter login cannot finalize a list", (await rpc(counter, "finalizeFoodList", day, "x")).status === 403);
  check("mentor operations no longer exist", (await rpc(admin, "getMentors")).status === 404);
  check("only admins can reset tokens", (await rpc(tokens, "resetTestTokens", day)).status === 403);
  check("unknown operations are rejected", (await rpc(admin, "dropEverything")).status === 404);

  // ---- Members: the token registry is standalone (students and interns are created here)
  const newStudent = (id, name) => ({ id, name, courseType: "Bachelor", department: "Computer Science and Engineering", year: 2, email: `${id.toLowerCase()}@test.local`, phone: "9000000000" });
  const made = await rpc(tokens, "createStudent", newStudent(STUDENT, "Test Student A"));
  check("student is created in the registry", made.result?.success === true, JSON.stringify(made.result || made.detail));
  check("a duplicate student id is refused", (await rpc(tokens, "createStudent", newStudent(STUDENT, "Again"))).result?.success === false);
  check("second student is created", (await rpc(tokens, "createStudent", newStudent(OTHER, "Test Student B"))).result?.success === true);
  const listed = (await rpc(tokens, "getStudents")).result || [];
  const created = listed.find((m) => m.id === STUDENT);
  check("student is listed as a Student, not tied to STIC", Boolean(created) && created.category === "Student");
  check("student resolves by id", (await rpc(tokens, "getStudentById", STUDENT)).result?.id === STUDENT);

  // M.E. students (4-letter prefix, e.g. SECP25ES01) are Master students with an M.E. department.
  const meId = `SECP25ES${String(stamp).slice(-6)}`;
  const me = await rpc(tokens, "createStudent", { id: meId, name: "Test ME Student", courseType: "Master", department: "Embedded System Technologies (M.E.)", year: 2, email: `${meId.toLowerCase()}@test.local` });
  check("an M.E. student is saved as Master with an M.E. department", me.result?.success === true && me.result?.student?.courseType === "Master" && me.result?.student?.department === "Embedded System Technologies (M.E.)", JSON.stringify(me.result));

  // ---- Startup interns: only the startup name is required, any ID is accepted
  const intern = await rpc(tokens, "createIntern", { startupName: "Test Startup Pvt" });
  internId = intern.result?.student?.id;
  check("intern needs only a startup name (ID is generated)", intern.result?.success === true && /^INT-\d{4}$/.test(internId || ""), JSON.stringify(intern.result));
  check("intern name defaults to the startup name", intern.result?.student?.name === "Test Startup Pvt" && intern.result?.student?.startupName === "Test Startup Pvt");
  check("intern has no email or phone requirement", intern.result?.student?.email === "" && !intern.result?.student?.phone);
  const customId = `ZX-${stamp}-A`;
  const custom = await rpc(tokens, "createIntern", { startupName: "Another Startup", id: customId.toLowerCase() });
  check("any ID can become the intern's ID", custom.result?.success === true && custom.result?.student?.id === customId, JSON.stringify(custom.result));
  check("the same ID cannot be registered twice", (await rpc(tokens, "createIntern", { startupName: "X", id: customId })).result?.success === false);
  check("a startup name is required", (await rpc(tokens, "createIntern", { startupName: "  " })).result?.success === false);

  // Scanning an unknown ID on a food list: asks for the startup, then that ID becomes the intern's.
  const third = addDays(day, 5);
  const unknownId = `NEW-${stamp}`;
  const probe = await rpc(tokens, "scanStudentIntoDailyFoodList", unknownId, third, "test");
  check("an unknown scanned ID asks for a startup name", probe.result?.notFound === true && probe.result?.canRegisterStartup === true, JSON.stringify(probe.result));
  const fragment = await rpc(tokens, "scanStudentIntoDailyFoodList", "TEST", third, "test");
  check("a scanned code is never matched against names", fragment.result?.notFound === true, JSON.stringify(fragment.result));
  const registered = await rpc(tokens, "scanStudentIntoDailyFoodList", unknownId, third, "test", "Scanned Startup");
  check("giving the startup name registers the ID and adds it to the list", registered.result?.success === true && registered.result?.entry?.studentId === unknownId, JSON.stringify(registered.result));
  const thirdList = await rpc(tokens, "getDailyFoodList", third);
  check("the new intern is on that list", (thirdList.result?.entries || []).some((e) => e.studentId === unknownId && e.category === "Intern"));
  const rescan = await rpc(tokens, "scanStudentIntoDailyFoodList", unknownId, third, "test");
  check("scanning them again says they are already on the list", rescan.result?.alreadyAdded === true);
  const editIntern = await rpc(tokens, "updateStudent", unknownId, { name: "", department: "Renamed Startup", year: 0, email: "", status: "Active" });
  check("an intern can be edited with just a startup name", editIntern.result?.success === true && editIntern.result?.student?.startupName === "Renamed Startup", JSON.stringify(editIntern.result));

  // ---- Daily food list: draft, finalize, unlock
  const add1 = await rpc(tokens, "addStudentToDailyList", day, STUDENT, "test");
  check("STIC student is added to the list", add1.result?.success === true, JSON.stringify(add1.result));
  check("adding the same member twice is refused", (await rpc(tokens, "addStudentToDailyList", day, STUDENT)).result?.success === false);
  const add2 = await rpc(tokens, "addStudentToDailyList", day, internId);
  check("intern is added to the list", add2.result?.success === true, JSON.stringify(add2.result));
  const list = await rpc(tokens, "getDailyFoodList", day);
  check("list has both members, still a draft", list.result?.entries?.length === 2 && list.result?.status === "Draft");

  // Tokens only come from a locked list.
  const early = await rpc(counter, "issueFoodToken", STUDENT, undefined, day, "DINNER", { skipServerPrint: true });
  check("no token while the list is still a draft", early.result?.success === false && /not finalized/i.test(early.result?.message || ""), JSON.stringify(early.result));
  const earlyVerify = await rpc(counter, "verifyStudentScan", STUDENT, day, "DINNER");
  check("scan reports the list is not finalized", earlyVerify.result?.isEligible === false && /not finalized/i.test(earlyVerify.result?.message || ""));

  check("finalize locks the list", (await rpc(tokens, "finalizeFoodList", day, "Tester")).result?.success === true);
  check("a finalized list cannot be changed", (await rpc(tokens, "addStudentToDailyList", day, OTHER)).result?.success === false);
  check("unlocking returns it to draft", (await rpc(tokens, "reopenFoodList", day)).result?.success === true);
  check("tokens stop while a list is unlocked", (await rpc(counter, "issueFoodToken", STUDENT, undefined, day, "DINNER", { skipServerPrint: true })).result?.success === false);
  check("finalize again", (await rpc(tokens, "finalizeFoodList", day, "Tester")).result?.success === true);

  // ---- Tokens: dinner from the list, breakfast + lunch next morning from the same list
  const dinner = await rpc(counter, "issueFoodToken", STUDENT, undefined, day, "DINNER", { skipServerPrint: true });
  check("dinner token is issued from the list", dinner.result?.success === true && /^INC-\d{6}-\d{3}$/.test(dinner.result?.token?.tokenNumber || ""), JSON.stringify(dinner.result));
  const again = await rpc(counter, "issueFoodToken", STUDENT, undefined, day, "DINNER", { skipServerPrint: true });
  check("a second dinner token is refused as a duplicate", again.result?.success === false && again.result?.isDuplicate === true);
  const breakfast = await rpc(counter, "issueFoodToken", STUDENT, undefined, next, "BREAKFAST", { skipServerPrint: true });
  check("breakfast next morning uses the previous night's list", breakfast.result?.success === true, JSON.stringify(breakfast.result));
  const lunch = await rpc(counter, "issueFoodToken", STUDENT, undefined, next, "LUNCH", { skipServerPrint: true });
  check("lunch next morning uses the same list", lunch.result?.success === true, JSON.stringify(lunch.result));
  const verifyOther = await rpc(counter, "verifyStudentScan", OTHER, day, "DINNER");
  check("a member not on the list is not eligible", verifyOther.result?.found === true && verifyOther.result?.isEligible === false);
  const issueOther = await rpc(counter, "issueFoodToken", OTHER, undefined, day, "DINNER", { skipServerPrint: true });
  check("no token for a member not on the list", issueOther.result?.success === false);
  check("unknown ids are reported as not found", (await rpc(counter, "verifyStudentScan", "ZZZ99XX999", day, "DINNER")).result?.found === false);
  const burst = await Promise.all([1, 2, 3, 4].map(() => rpc(counter, "issueFoodToken", internId, undefined, day, "DINNER", { skipServerPrint: true })));
  check("concurrent scans issue exactly one token", burst.filter((r) => r.result?.success === true).length === 1, JSON.stringify(burst.map((r) => r.result?.message)));

  check("a member with tokens cannot be removed from the list", (await rpc(tokens, "reopenFoodList", day)).result?.success === true && (await rpc(tokens, "removeStudentFromDailyList", day, STUDENT)).result?.success === false);

  // ---- Audit, reports, exports
  const audit = await rpc(tokens, "getNightStayBatchAudit", day);
  const row = (audit.result?.students || []).find((s) => s.studentId === STUDENT);
  check("night-stay audit shows all three meals for the student", row && row.mealsClaimed === 3, JSON.stringify(row));
  const report = await rpc(tokens, "getReport", { from: day, to: next });
  const daily = (report.result?.daily || []).find((d) => d.date === day);
  check("report counts the list and dinner tokens", daily && daily.eligible === 2 && daily.dinner === 2, JSON.stringify(daily));
  const history = await rpc(tokens, "getStudentHistory", STUDENT);
  check("member history lists the tokens", history.result?.found === true && history.result.tokens.some((t) => t.date === day));

  const csv = await fetch(`${BASE}/tokens/reports/export?type=foodlist&date=${day}&format=csv`, { headers: { Authorization: `Bearer ${tokens}` } });
  const csvText = await csv.text();
  check("food list exports as CSV", csv.status === 200 && csvText.includes(STUDENT), `HTTP ${csv.status}`);
  check("exports need a login", (await fetch(`${BASE}/tokens/reports/export?type=foodlist&date=${day}&format=csv`)).status === 401);
  check("counter login cannot export", (await fetch(`${BASE}/tokens/reports/export?type=foodlist&date=${day}&format=csv`, { headers: { Authorization: `Bearer ${counter}` } })).status === 403);
  const sync = await http("GET", `/tokens/food-list-sync?date=${day}&knownCount=-1`, tokens);
  check("food list sync returns the entries", sync.status === 200 && sync.data.changed === true && sync.data.entries.length === 2);
  const unchanged = await http("GET", `/tokens/food-list-sync?date=${day}&knownCount=2`, tokens);
  check("food list sync reports no change when the count matches", unchanged.data.changed === false);

  // ---- Phone scanner endpoint
  const scan = await http("POST", "/tokens/scan-submit", counter, { studentId: OTHER, mode: "token", date: day });
  check("phone scan reports an ineligible member", scan.status === 200 && scan.data.success === false);
  const intake = await http("POST", "/tokens/scan-submit", counter, { studentId: OTHER, mode: "intake", date: day });
  check("the counter login cannot add people to the food list", intake.status === 403);

  // ---- Clean up everything this run created
  await rpc(admin, "resetTestTokens", day);
  await rpc(admin, "resetTestTokens", next);
  await rpc(tokens, "reopenFoodList", day);
  await rpc(tokens, "removeStudentFromDailyList", day, STUDENT);
  await rpc(tokens, "removeStudentFromDailyList", day, internId);
  await rpc(tokens, "removeStudentFromDailyList", third, unknownId);
  for (const id of [internId, customId, unknownId, meId, STUDENT, OTHER]) if (id) await rpc(tokens, "deleteStudent", id);
  await rpc(admin, "deleteEmptyFoodList", third);
  const left = await rpc(tokens, "getDailyFoodList", day);
  await rpc(admin, "deleteEmptyFoodList", day);
  await rpc(admin, "deleteEmptyFoodList", next);
  check("test data cleaned up", (left.result?.entries || []).length === 0);

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
  process.exit(failures ? 1 : 0);
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

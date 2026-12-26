import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { attendanceRequestError, approveAttendanceRequest, rejectAttendanceRequest, loanPlan, loanSummary, documentFileError, fileSizeLabel, emptyCompanyProfile, cleanCompanyProfile, companyProfileErrors, assertValidData, migrateData, workingDates, payday, payrollIssues, payrollSourceKey, customValuesError, customSnapshot, fieldValueLabel, deleteCustomField, dropdownOptionUsage, normalizeNames, deleteEmployee, PLI_ATTENDANCE_TIMINGS, attendanceTimingFor, attendancePunctuality, attendanceWorkMinutes, formatDuration, asDate } from '../lib/hr.ts';
import {
  seedData,
  netPay,
  makePayroll,
  payrollTotal,
  validateLeave,
  daysBetween,
  attendanceFor,
  usedLeave,
} from "../lib/hr.ts";

test("payroll includes allowances and bonuses and subtracts deductions", () => {
  assert.equal(
    netPay({ salary: 50000, allowance: 8000, bonus: 2500, deduction: 3000 }),
    57500,
  );
});
test("seed workspace has a complete team and three finalized payroll months", () => {
  const data = seedData();
  assert.equal(data.employees.length, 24);
  assert.equal(new Set(data.employees.map((e) => e.department)).size, 5);
  assert.equal(data.payrolls.length, 3);
  assert.ok(
    data.payrolls.every(
      (p) => p.status === "Finalized" && p.rows.length === 24,
    ),
  );
  assert.equal(new Set(data.payrolls.map((p) => p.month)).size, 3);
});
test("a draft excludes archived employees and future joiners", () => {
  const data = seedData();
  data.employees[0].status = "Archived";
  data.employees[1].joined = "2099-01-01";
  assert.equal(makePayroll(data, "2026-12").rows.length, 22);
});
test("payroll snapshots retain salaries and names after employee edits", () => {
  const data = seedData();
  const run = makePayroll(data, "2026-12");
  const total = payrollTotal(run);
  const name = run.rows[0].name;
  data.employees[0].salary = 900000;
  data.employees[0].name = "Changed Name";
  assert.equal(payrollTotal(run), total);
  assert.equal(run.rows[0].name, name);
});
const request = (overrides = {}) => ({
  id: "test-leave",
  employeeId: "EMP-001",
  type: "Annual",
  start: "2026-06-10",
  end: "2026-06-12",
  reason: "Time off",
  status: "Pending",
  ...overrides,
});
test("leave dates use inclusive calendar days and reject reversed or cross-year ranges", () => {
  const data = seedData();
  data.leaves = [];
  assert.equal(daysBetween("2026-06-10", "2026-06-12"), 3);
  assert.equal(validateLeave(data, request()), "");
  assert.match(
    validateLeave(data, request({ end: "2026-06-09" })),
    /valid date range/,
  );
  assert.match(
    validateLeave(data, request({ start: "2026-12-31", end: "2027-01-01" })),
    /one calendar year/,
  );
});
test("leave rejects overlap with approved and pending requests, but ignores rejected requests", () => {
  const data = seedData();
  data.leaves = [request({ id: "existing", status: "Approved" })];
  assert.match(
    validateLeave(data, request({ start: "2026-06-12", end: "2026-06-13" })),
    /already has leave/,
  );
  data.leaves[0].status = "Pending";
  assert.match(validateLeave(data, request()), /already has leave/);
  data.leaves[0].status = "Rejected";
  assert.equal(validateLeave(data, request()), "");
});
test("leave balance reserves pending days and is checked again at approval", () => {
  const data = seedData();
  data.leaves = [
    request({
      id: "existing",
      start: "2026-01-01",
      end: "2026-01-23",
      status: "Approved",
    }),
  ];
  assert.match(validateLeave(data, request()), /24-day annual allowance/);
  assert.equal(usedLeave(data, "EMP-001", "2026"), 23);
  data.leaves[0].status = "Pending";
  assert.match(validateLeave(data, request()), /24-day annual allowance/);
  assert.equal(validateLeave(data, request(), true), "");
});
test("approved leave overrides attendance while pending requests do not", () => {
  const data = seedData();
  data.attendance = [
    { employeeId: "EMP-001", date: "2026-06-10", status: "Present" },
  ];
  data.leaves = [request()];
  assert.equal(attendanceFor(data, "EMP-001", "2026-06-10"), "Present");
  data.leaves[0].status = "Approved";
  assert.equal(attendanceFor(data, "EMP-001", "2026-06-10"), "On leave");
  assert.equal(attendanceFor(data, "EMP-002", "2026-06-10"), "Unmarked");
});

function oneEmployee() {
  const data = seedData();
  data.employees = [{ ...data.employees[0], joined: '2020-01-01', salary: 26000, allowance: 2600, deduction: 1300, componentValues: { 'pay-allowance': 2600, 'pay-deduction': 1300 } }];
  data.payrolls = []; data.leaves = []; data.events = []; data.attendance = [];
  data.attendance = workingDates(data, '2026-06').map(date => ({ employeeId: data.employees[0].id, date, status: 'Present', customValues: {} }));
  return data;
}
function withFields() {
  const data = oneEmployee();
  data.dropdownLists = [{ id: 'sites', name: 'Sites', options: [{ id: 'main', label: 'Main office', active: true }, { id: 'client', label: 'Client office', active: true }] }];
  data.customFields = ['employee', 'attendance', 'payroll'].map(scope => ({ id: `field-${scope}`, label: 'Site', scope, type: 'dropdown', listId: 'sites', required: true }));
  data.employees[0].customValues = { 'field-employee': 'main' };
  data.attendance[0].customValues = { 'field-attendance': 'main' };
  return data;
}
test('version 3 seed and normalized data satisfy the complete storage contract', () => {
  const data = seedData(); assert.equal(data.version, 3); assert.doesNotThrow(() => assertValidData(data));
  assert.equal(payrollSourceKey(normalizeNames(data), '2026-06'), payrollSourceKey(normalizeNames(normalizeNames(data)), '2026-06'));
});
test('working days include Monday through Saturday and exclude Sunday and holidays', () => {
  const data = oneEmployee();
  assert.deepEqual(data.config.attendance.workdays, [1, 2, 3, 4, 5, 6]);
  assert.equal(workingDates(data, '2026-06').length, 26);
  data.events = [{ id: 'holiday', title: 'Holiday', date: '2026-06-01', category: 'Holiday', description: '' }];
  assert.equal(workingDates(data, '2026-06').length, 25);
  data.config.attendance.workdays = [1]; assert.equal(workingDates(data, '2026-06').length, 4);
});
test('joining and last working dates prorate basic and recurring earnings', () => {
  const data = oneEmployee(); data.employees[0].joined = '2026-06-16';
  const row = makePayroll(data, '2026-06').rows[0];
  assert.equal(row.paidDays, 13); assert.equal(row.salary, 13000); assert.equal(row.allowance, 1300); assert.equal(netPay(row), 13000);
  data.employees[0].joined = '2020-01-01'; data.employees[0].lastDay = '2026-06-15'; data.employees[0].status = 'Archived';
  assert.equal(makePayroll(data, '2026-06').rows[0].paidDays, 13);
});
test('absences and unpaid leave reduce pay while paid leave remains paid', () => {
  const data = oneEmployee(); data.attendance.find(a => a.date === '2026-06-02').status = 'Absent';
  data.leaves = [request({ id: 'paid', typeId: 'leave-annual', start: '2026-06-03', end: '2026-06-03', status: 'Approved' }), request({ id: 'unpaid', type: 'Unpaid', typeId: 'leave-unpaid', start: '2026-06-04', end: '2026-06-04', status: 'Approved' })];
  const row = makePayroll(data, '2026-06').rows[0];
  assert.equal(row.paidDays, 24); assert.equal(row.unpaidDays, 2); assert.equal(row.salary, 24000); assert.equal(netPay(row), 25100);
});
test('percentage items use basic salary and overtime contributes to net pay', () => {
  const data = oneEmployee(); data.config.payroll.items.push({ id: 'percent', name: 'Percentage deduction', kind: 'deduction', method: 'percent', value: 5, active: true }); data.employees[0].componentValues.percent = 5;
  data.config.payroll.overtimeEnabled = true; data.config.payroll.overtimeRate = 150;
  const run = makePayroll(data, '2026-06'); const row = run.rows[0];
  assert.equal(row.deduction, 2600); assert.equal(netPay(row), 26000);
  row.overtimeHours = 2; row.overtimePay = 300; assert.equal(netPay(row), 26300);
  assert.deepEqual(payrollIssues(data, run), []);
});
test('missing attendance and changed source data block finalization', () => {
  const data = oneEmployee(); data.attendance = data.attendance.filter(a => a.date !== '2026-06-05');
  const run = makePayroll(data, '2026-06'); assert.deepEqual(run.rows[0].missingDates, ['2026-06-05']);
  assert.ok(payrollIssues(data, run).some(e => e.includes('attendance entries')));
  data.attendance.push({ employeeId: 'EMP-001', date: '2026-06-05', status: 'Remote' });
  assert.ok(payrollIssues(data, run).some(e => e.includes('Source data changed')));
  const recalculated = makePayroll(data, '2026-06'); assert.deepEqual(payrollIssues(data, recalculated), []);
});
test('payday moves to the previous working day', () => {
  const data = oneEmployee(); assert.equal(payday(data, '2026-05'), '2026-05-30');
  data.events.push({ id: 'holiday', title: 'Holiday', date: '2026-05-30', category: 'Holiday', description: '' });
  assert.equal(payday(data, '2026-05'), '2026-05-29');
});
test('required fields apply to their own area and inactive selections remain readable', () => {
  const data = withFields();
  assert.equal(customValuesError(data, 'employee', data.employees[0].customValues), '');
  assert.match(customValuesError(data, 'attendance', {}), /Site is required/);
  const run = makePayroll(data, '2026-06'); assert.ok(payrollIssues(data, run).some(e => e.includes('Site is required')));
  data.dropdownLists[0].options[0].active = false;
  assert.equal(customValuesError(data, 'employee', { 'field-employee': 'main' }, { 'field-employee': 'main' }), '');
  assert.match(customValuesError(data, 'employee', { 'field-employee': 'main' }, {}), /active/);
});
test('dropdown renames preserve IDs and finalized field snapshots', () => {
  const data = withFields(); const run = makePayroll(data, '2026-06'); run.rows[0].customValues = { 'field-payroll': 'main' }; run.rows[0].customSnapshot = customSnapshot(data, 'payroll', run.rows[0].customValues); run.status = 'Finalized'; data.payrolls = [run];
  assert.equal(dropdownOptionUsage(data, 'sites', 'main'), 2);
  data.dropdownLists[0].options[0].label = 'Head office';
  assert.equal(fieldValueLabel(data, data.customFields[0], 'main'), 'Head office');
  assert.equal(run.rows[0].customSnapshot[0].value, 'Main office');
  const cleaned = deleteCustomField(data, 'field-payroll');
  assert.equal(cleaned.payrolls[0].rows[0].customSnapshot[0].value, 'Main office'); assert.doesNotThrow(() => assertValidData(cleaned));
});
test('recalculation preserves payroll custom values and resets manual monetary adjustments', () => {
  const data = withFields(); const run = makePayroll(data, '2026-06'); run.rows[0].customValues = { 'field-payroll': 'client' }; run.rows[0].bonus = 900; data.payrolls = [run];
  const calculated = makePayroll(data, '2026-06'); assert.equal(calculated.rows[0].customValues['field-payroll'], 'client'); assert.equal(calculated.rows[0].bonus, 0);
});
test('employee deletion clears related editable data and preserves final payslips', () => {
  const data = oneEmployee(); const final = makePayroll(data, '2026-06'); final.status = 'Finalized'; const draft = makePayroll(data, '2026-07'); data.payrolls = [final, draft];
  const result = deleteEmployee(data, 'EMP-001'); assert.equal(result.employees.length, 0); assert.equal(result.attendance.length, 0); assert.equal(result.payrolls[0].rows.length, 1); assert.equal(result.payrolls[1].rows.length, 0); assert.doesNotThrow(() => assertValidData(result));
});
test('version 1 migration preserves employee edits and all final payroll amounts', () => {
  const data = structuredClone(seedData()); const totals = data.payrolls.map(payrollTotal); data.version = 1;
  delete data.config; delete data.lists; delete data.customFields; delete data.dropdownLists;
  data.employees[0].name = 'Existing Employee'; data.employees[0].salary = 75000;
  const migrated = migrateData(data); assert.equal(migrated.version, 3); assert.equal(migrated.employees[0].name, 'Existing Employee'); assert.equal(migrated.employees[0].salary, 75000); assert.deepEqual(migrated.payrolls.map(payrollTotal), totals);
});
test('version 2 migration converts saved dropdown labels to stable option IDs', () => {
  const data = structuredClone(seedData()); data.version = 2; delete data.dropdownLists;
  data.customFields = [{ id: 'grade', label: 'Grade', type: 'dropdown', required: true, options: ['Junior', 'Senior'] }];
  data.employees[0].customValues = { grade: 'Senior' };
  const migrated = migrateData(data); assert.equal(migrated.customFields[0].scope, 'employee'); assert.equal(fieldValueLabel(migrated, migrated.customFields[0], migrated.employees[0].customValues.grade), 'Senior'); assert.notEqual(migrated.employees[0].customValues.grade, 'Senior');
});
test('backup validation rejects dangling references, duplicate IDs, and inconsistent totals', () => {
  const data = withFields(); assert.doesNotThrow(() => assertValidData(data));
  const missing = structuredClone(data); missing.customFields[0].listId = 'missing'; assert.throws(() => migrateData(missing), /dropdown reference/);
  const duplicate = structuredClone(data); duplicate.employees.push(structuredClone(duplicate.employees[0])); assert.throws(() => migrateData(duplicate), /Duplicate employee/);
  const wrongScope = structuredClone(data); wrongScope.employees[0].customValues['field-attendance'] = 'main'; assert.throws(() => migrateData(wrongScope), /custom field/);
  const totals = oneEmployee(); totals.payrolls = [makePayroll(totals, '2026-06')]; totals.payrolls[0].rows[0].allowance++; assert.throws(() => migrateData(totals), /item totals/);
});
test('PLI attendance timings support all 3 shifts, 1h break / 8h net hours, and Saturday backfill migration', () => {
  const data = seedData();
  assert.deepEqual(data.config.attendance.timings.map(t => `${t.start}-${t.end}`), ['08:00-17:00', '09:00-18:00', '10:00-19:00']);
  const seededShifts = new Set(data.attendance.filter(a => a.timingId).map(a => a.timingId));
  assert.deepEqual([...seededShifts].sort(), ['shift-10-7', 'shift-8-5', 'shift-9-6']);
  const legacy = structuredClone(data);
  legacy.config.attendance.workdays = [1, 2, 3, 4, 5];
  delete legacy.config.attendance.sixDayWeekApplied;
  legacy.attendance = legacy.attendance.filter(a => asDate(a.date).getDay() !== 6);
  const migrated = migrateData(legacy);
  assert.deepEqual(migrated.config.attendance.workdays, [1, 2, 3, 4, 5, 6]);
  assert.equal(migrated.config.attendance.sixDayWeekApplied, true);
  assert.ok(migrated.attendance.some(a => asDate(a.date).getDay() === 6));
  migrated.config.attendance.workdays = [1, 2, 3, 4, 5];
  assert.deepEqual(migrateData(migrated).config.attendance.workdays, [1, 2, 3, 4, 5]);
  const shift8 = PLI_ATTENDANCE_TIMINGS[0];
  assert.deepEqual(attendancePunctuality({ status: 'Present', checkIn: '08:00' }, shift8), { label: 'On time', lateMinutes: 0 });
  assert.deepEqual(attendancePunctuality({ status: 'Remote', checkIn: '08:20' }, shift8), { label: 'Late', lateMinutes: 20 });
  assert.equal(attendancePunctuality({ status: 'Absent', checkIn: '08:20' }, shift8), null);
  assert.equal(attendanceWorkMinutes({ status: 'Present', checkIn: '08:00', checkOut: '17:00' }, shift8), 480);
  assert.equal(formatDuration(attendanceWorkMinutes({ status: 'Present', checkIn: '08:15', checkOut: '17:00' }, shift8)), '7h 45m');
  assert.equal(attendanceTimingFor(migrated, { timingId: 'shift-10-7' }).start, '10:00');
  const invalidTiming = structuredClone(data);
  invalidTiming.config.attendance.timings[0].end = '07:00';
  assert.throws(() => migrateData(invalidTiming), /attendance timings/);
});

/* ------------------------------- Bulk import ------------------------------- */
import {
  parseCSV,
  buildExcel,
  readImportFile,
  attendanceTemplate,
  employeeTemplate,
  parseImportDate,
  parseImportTime,
  importEmployees,
  importAttendance,
  importPayrollAdjustments,
  isWorkingDay as importIsWorkingDay,
  assertValidData as importAssertValid,
  normalizeNames as importNormalize,
} from "../lib/hr.ts";

test("CSV parser handles quotes, BOM, semicolons and the export formula guard", () => {
  const t = parseCSV('\uFEFFName;Note\r\n"Shah, Ishita";"said ""hi"""\n\nA;\'-5\n');
  assert.deepEqual(t.headers, ["Name", "Note"]);
  assert.deepEqual(t.rows, [["Shah, Ishita", 'said "hi"'], ["A", "-5"]]);
  assert.deepEqual(t.lines, [2, 4]);
});

test("import dates and times accept common biometric formats", () => {
  assert.equal(parseImportDate("2026-12-05"), "2026-12-05");
  assert.equal(parseImportDate("05/12/2026"), "2026-12-05");
  assert.equal(parseImportDate("5-Dec-2026"), "2026-12-05");
  assert.equal(parseImportDate("31/02/2026"), null);
  assert.equal(parseImportTime("9:05 PM"), "21:05");
  assert.equal(parseImportTime("12:10 am"), "00:10");
  assert.equal(parseImportTime("09:05:33"), "09:05");
  assert.equal(parseImportTime("25:00"), null);
});

test("employee import adds, updates by number, creates lists and reports errors", () => {
  const data = seedData();
  const first = data.employees[0];
  const csv = [
    "Employee number,Name,Email,Department,Job title,Location,Joining date,Basic salary",
    `${first.code},,,,,,,99000`,
    "EMP-900,New Person,new.person@example.com,Logistics,Driver,Pune,01/04/2026,30000",
    `EMP-901,Dup Email,${first.email},,,,,20000`,
    "EMP-902,No Salary,ns@example.com,,,,,",
  ].join("\n");
  const out = importEmployees(data, parseCSV(csv), "add-update");
  assert.deepEqual(out.results.map((r) => r.action), ["update", "add", "error", "error"]);
  const updated = out.data.employees.find((e) => e.id === first.id);
  assert.equal(updated.salary, 99000);
  assert.equal(updated.name, first.name);
  const added = out.data.employees.find((e) => e.code === "EMP-900");
  assert.equal(added.department, "Logistics");
  assert.equal(added.joined, "2026-04-01");
  assert.ok(out.data.lists.roles.some((r) => r.name === "Driver"));
  assert.equal(data.employees.length + 1, out.data.employees.length);
  importAssertValid(importNormalize(out.data));
  const skipped = importEmployees(data, parseCSV(csv), "add-only");
  assert.equal(skipped.results[0].action, "skip");
});

test("attendance import merges raw punches into one day and respects fill-missing mode", () => {
  const data = seedData();
  data.attendance = [];
  data.leaves = [];
  const e = data.employees.find((x) => x.status === "Active");
  const d = new Date();
  d.setDate(d.getDate() - 1);
  let day = d.toISOString().slice(0, 10);
  while (!importIsWorkingDay(data, day)) {
    d.setDate(d.getDate() - 1);
    day = d.toISOString().slice(0, 10);
  }
  const num = String(Number(e.code.replace(/\D/g, "")));
  const csv = [
    "User ID,Date Time",
    `${num},${day} 18:20:00`,
    `${num},${day} 09:07:12`,
    `${num},${day} 13:00:00`,
    `UNKNOWN,${day} 09:00`,
  ].join("\n");
  const out = importAttendance(data, parseCSV(csv), "missing-only");
  const rec = out.data.attendance.find((a) => a.employeeId === e.id && a.date === day);
  assert.equal(rec.status, "Present");
  assert.equal(rec.checkIn, "09:07");
  assert.equal(rec.checkOut, "18:20");
  assert.equal(rec.timingId, "shift-9-6");
  assert.equal(out.results.filter((r) => r.action === "error").length, 1);
  importAssertValid(out.data);
  const again = importAttendance(out.data, parseCSV(csv), "missing-only");
  assert.ok(again.results.some((r) => r.action === "skip"));
  const absent = importAttendance(out.data, parseCSV(`Employee number,Date,Status\n${e.code},${day},A`), "overwrite");
  assert.equal(absent.data.attendance.find((a) => a.employeeId === e.id && a.date === day).status, "Absent");
});

test("payroll adjustment import updates draft rows and rejects finalized runs", () => {
  const data = seedData();
  const finalized = data.payrolls[0];
  const row = finalized.rows[0];
  const csv = `Employee number,Bonus,Overtime hours\n${row.employeeCode},1500,4`;
  assert.equal(importPayrollAdjustments(data, parseCSV(csv), finalized.month).results[0].action, "error");
  data.payrolls[0] = { ...finalized, status: "Draft" };
  data.config.payroll.overtimeEnabled = true;
  const out = importPayrollAdjustments(data, parseCSV(csv + "\nNOPE,1,1"), finalized.month);
  const r = out.data.payrolls[0].rows[0];
  assert.equal(r.bonus, 1500);
  assert.equal(r.overtimeHours, 4);
  assert.equal(r.overtimePay, Math.round(4 * (r.overtimeRate ?? 0)));
  assert.deepEqual(out.results.map((x) => x.action), ["update", "error"]);
});
test("company details are cleaned, checked, and optional in saved data", () => {
  const data = seedData();
  assert.equal(data.settings.profile, undefined);
  assert.doesNotThrow(() => assertValidData(data));

  const raw = emptyCompanyProfile();
  assert.deepEqual(companyProfileErrors(raw), {});
  Object.assign(raw, { pincode: "560 001", pan: "abcde1234f", tan: "abcd12345e", gstin: "29abcde1234f1z5", state: "Karnataka" });
  raw.registrations.pf = { enabled: true, number: "kd/mal/0012345/000" };
  raw.registrations.lwf = { enabled: false, number: "left over" };
  const clean = cleanCompanyProfile(raw);
  assert.equal(clean.pincode, "560001");
  assert.equal(clean.registrations.pf.number, "KDMAL0012345000");
  assert.equal(clean.registrations.lwf.number, "");
  assert.deepEqual(companyProfileErrors(clean), {});

  const key = payrollSourceKey(data, "2026-06");
  data.settings.profile = clean;
  assert.doesNotThrow(() => assertValidData(migrateData(JSON.parse(JSON.stringify(data)))));
  assert.equal(payrollSourceKey(data, "2026-06"), key, "address changes must not make payroll drafts stale");

  const bad = { ...clean, pincode: "012345", pan: "ABCDE12345", tan: "X", registrations: { ...clean.registrations, esic: { enabled: true, number: "123" }, pt: { enabled: true, number: "" } } };
  assert.deepEqual(Object.keys(companyProfileErrors(bad)).sort(), ["esic", "pan", "pincode", "pt", "tan"]);
  assert.match(companyProfileErrors({ ...clean, pan: "ZZZZZ1234F" }).gstin, /does not contain the PAN/);
  assert.ok(companyProfileErrors({ ...clean, logo: "data:image/svg+xml;base64,AAAA" }).logo);
  assert.throws(() => assertValidData({ ...data, settings: { ...data.settings, profile: bad } }));
  assert.throws(() => assertValidData({ ...data, settings: { ...data.settings, profile: { pan: "" } } }), /Invalid company details/);
});
test("employee documents are optional, checked, and removed with the employee", () => {
  const data = seedData();
  assert.equal(data.documents, undefined);
  assert.equal("documents" in deleteEmployee(data, data.employees[0].id), false);
  const [a, b] = data.employees;
  const doc = { id: "d1", employeeId: a.id, category: "ID proof", description: "", fileName: "aadhaar.PDF", size: 2048, uploadedOn: "2026-06-01" };
  data.documents = [doc, { ...doc, id: "d2", employeeId: b.id }];
  const restored = migrateData(JSON.parse(JSON.stringify(data)));
  assert.doesNotThrow(() => assertValidData(restored));
  assert.deepEqual(restored.documents, data.documents);
  assert.deepEqual(deleteEmployee(data, a.id).documents.map((d) => d.id), ["d2"]);
  for (const bad of [{ employeeId: "nobody" }, { category: "Secret" }, { fileName: "run.exe" }, { size: 6e6 }, { uploadedOn: "2026-02-31" }, { id: "d2" }])
    assert.throws(() => assertValidData({ ...data, documents: [{ ...doc, ...bad }, data.documents[1]] }), /Invalid employee documents/);
  assert.equal(documentFileError({ name: "a.png", size: 5 * 1024 * 1024 }), "");
  assert.match(documentFileError({ name: "a.png", size: 0 }), /empty/);
  assert.equal(fileSizeLabel(2048), "2 KB");
});
const loan = (overrides = {}) => ({
  id: "l1", employeeId: "EMP-001", name: "Personal", amount: 12000, interestType: "flat", annualRate: 10,
  perquisiteRate: 0, months: 12, startMonth: "2026-06", status: "Approved", createdOn: "2026-05-20", ...overrides,
});
const loanItem = (run) => run.rows[0].items.find((i) => i.componentId === "loan-l1");
const finalize = (data, month) => {
  data.payrolls = [...data.payrolls.filter((p) => p.month !== month), { ...makePayroll(data, month), status: "Finalized", finalizedAt: "2026-07-01" }];
};
test("loan plans cover flat, reducing, and interest-free loans", () => {
  assert.deepEqual(loanPlan(loan()), { total: 13200, interest: 1200, emi: 1100 });
  // Standard reducing-balance EMI for 1,00,000 at 12% over 12 months is 8,884.88.
  assert.deepEqual(loanPlan(loan({ amount: 100000, interestType: "reducing", annualRate: 12 })), { total: 106619, interest: 6619, emi: 8885 });
  assert.deepEqual(loanPlan(loan({ amount: 1000, interestType: "reducing", annualRate: 0, months: 3 })), { total: 1000, interest: 0, emi: 334 });
});
test("payroll deducts approved loans until they are repaid, and reopening restores the balance", () => {
  const data = oneEmployee(); data.payrolls = [];
  const before = makePayroll(data, "2026-06");
  data.loans = [loan({ status: "Pending" })];
  assert.equal(payrollSourceKey(data, "2026-06"), before.sourceKey);
  assert.equal(loanItem(makePayroll(data, "2026-06")), undefined);
  data.loans = [loan({ amount: 1000, annualRate: 0, months: 3 })];
  assert.notEqual(payrollSourceKey(data, "2026-06"), before.sourceKey);
  assert.equal(loanItem(makePayroll(data, "2026-05")), undefined);
  const june = makePayroll(data, "2026-06");
  assert.equal(loanItem(june).amount, 334);
  assert.equal(netPay(june.rows[0]), netPay(before.rows[0]) - 334);
  data.payrolls = [june]; assert.doesNotThrow(() => assertValidData(data));
  assert.equal(loanSummary(data, data.loans[0]).outstanding, 1000); // a draft repays nothing
  finalize(data, "2026-06");
  assert.equal(loanSummary(data, data.loans[0]).outstanding, 666);
  assert.equal(loanSummary(data, data.loans[0]).remaining, 2);
  data.payrolls[0].status = "Draft";
  assert.equal(loanSummary(data, data.loans[0]).outstanding, 1000);
});
test("the last EMI is only what is left, then the loan closes", () => {
  const data = oneEmployee(); data.loans = [loan({ amount: 1000, annualRate: 0, months: 3 })];
  const paid = makePayroll(data, "2026-06"); paid.status = "Finalized"; loanItem(paid).amount = 900; data.payrolls = [paid];
  // July has no attendance in this fixture, so check the amount due rather than the amount taken.
  assert.equal(loanItem(makePayroll(data, "2026-07")).rate, 100);
  loanItem(paid).amount = 1000;
  assert.equal(loanSummary(data, data.loans[0]).state, "Closed");
  assert.equal(loanItem(makePayroll(data, "2026-07")), undefined);
});
test("loan deductions never exceed available pay or the outstanding amount", () => {
  const data = oneEmployee(); data.payrolls = []; data.loans = [loan({ amount: 900000, months: 1 })];
  const run = makePayroll(data, "2026-06");
  assert.equal(netPay(run.rows[0]), 0);
  assert.ok(loanItem(run).amount < loanItem(run).rate);
  data.loans = [loan({ amount: 1000, annualRate: 0, months: 1 })];
  const edited = makePayroll(data, "2026-06"); loanItem(edited).amount = 1500; edited.rows[0].deduction += 500;
  assert.ok(payrollIssues(data, edited).some((i) => /more than the amount outstanding/.test(i)));
});
test("loans are optional, checked, and removed with the employee", () => {
  const data = seedData();
  assert.equal(data.loans, undefined);
  data.loans = [loan(), loan({ id: "l2", employeeId: "EMP-002" })];
  assert.deepEqual(migrateData(JSON.parse(JSON.stringify(data))).loans, data.loans);
  assert.deepEqual(deleteEmployee(data, "EMP-001").loans.map((l) => l.id), ["l2"]);
  for (const bad of [{ employeeId: "nobody" }, { amount: 0 }, { amount: 10.5 }, { months: 0 }, { annualRate: -1 }, { annualRate: 101 }, { interestType: "other" }, { startMonth: "2026-13" }, { name: " " }, { status: "Closed" }, { id: "l2" }])
    assert.throws(() => assertValidData({ ...data, loans: [loan(bad), data.loans[1]] }), /Invalid loan records/);
});
test("excel files keep numbers, text, and codes when exported and read back", async () => {
  const rows = [["Employee number", "Name", "Basic", "Note"], ["007", "=1+1", 1234.5, ""], [], ["EMP-2", "Ishita, \"S\" शाह", 0, "-5"]];
  const file = await buildExcel(rows);
  const sheet = XLSX.read(file, { type: "array", cellFormula: true }).Sheets.Sheet1;
  assert.equal(sheet.C2.t, "n");
  assert.deepEqual([sheet.B2.t, sheet.B2.v, sheet.B2.f], ["s", "=1+1", undefined]);
  const table = await readImportFile("team.XLSX", file);
  assert.deepEqual(table.headers, rows[0]);
  assert.deepEqual(table.rows, [["007", "=1+1", "1234.5"], ["EMP-2", "Ishita, \"S\" शाह", "0", "-5"]].map((r, i) => (i ? r : [...r, ...table.rows[0].slice(3)])));
  assert.deepEqual(table.lines, [2, 4]);
  const csv = await readImportFile("team.csv", new TextEncoder().encode("Name,Basic\nAsha,007\n").buffer);
  assert.deepEqual(csv.rows, [["Asha", "007"]]);
});
test("excel punch logs with real date and time cells import in xlsx and old xls files", async () => {
  const data = seedData();
  const e = data.employees[0];
  const day = workingDates(data, "2026-06").find((d) => attendanceFor(data, e.id, d) !== "On leave");
  data.attendance = data.attendance.filter((a) => a.date !== day);
  const serial = (Date.parse(day) - Date.UTC(1899, 11, 30)) / 864e5;
  for (const [bookType, date1904] of [["xlsx", false], ["biff8", false], ["xlsx", true]]) {
    const base = serial - (date1904 ? 1462 : 0);
    // 09:05 and 18:10 are not exact fractions of a day, so they check rounding.
    const sheet = XLSX.utils.aoa_to_sheet([["Emp code", "Punch datetime"], [Number(e.code.replace(/\D/g, "")), base + 545 / 1440], [Number(e.code.replace(/\D/g, "")), base + 1090 / 1440]]);
    sheet.B2.z = sheet.B3.z = "dd/mm/yyyy hh:mm";
    const book = { SheetNames: ["Cover", "Punches"], Sheets: { Cover: XLSX.utils.aoa_to_sheet([["ignore me"]]), Punches: sheet }, Workbook: { Sheets: [{ Hidden: 1 }, { Hidden: 0 }], WBProps: { date1904 } } };
    const table = await readImportFile(bookType === "biff8" ? "log.xls" : "log.xlsx", XLSX.write(book, { bookType, type: "array" }));
    assert.deepEqual(table.rows.map((r) => r[1]), [`${day} 09:05:00`, `${day} 18:10:00`], `${bookType} ${date1904}`);
    table.headers[1] = "Date"; // a separate date and time column
    const split = { ...table, headers: ["Employee number", "Date", "Punch time"], rows: table.rows.map((r) => [r[0], ...r[1].split(" ")]) };
    const record = importAttendance(data, split, "missing-only").data.attendance.find((a) => a.employeeId === e.id && a.date === day);
    assert.deepEqual([record.status, record.checkIn], ["Present", "09:05"]);
  }
  // Separate date and time cells, a zero-padded code, a percentage, and a web page saved as .xls.
  const sheet = XLSX.utils.aoa_to_sheet([["Code", "Date", "In", "Share"], [7, serial, 542 / 1440, 0.12]]);
  sheet.A2.z = "0000"; sheet.B2.z = "m/d/yy"; sheet.C2.z = "h:mm AM/PM"; sheet.D2.z = "0%";
  const file = XLSX.write({ SheetNames: ["A"], Sheets: { A: sheet } }, { bookType: "xlsx", type: "array" });
  assert.deepEqual((await readImportFile("a.xlsx", file)).rows, [["0007", day, "09:02:00", "12%"]]);
  const html = new TextEncoder().encode("<html><body><table><tr><td>Code</td><td>Date</td></tr><tr><td>007</td><td>03/06/2026</td></tr></table></body></html>").buffer;
  assert.deepEqual((await readImportFile("web.xls", html)).rows, [["007", "03/06/2026"]]);
});
test("excel templates can be imported as downloaded", async () => {
  const data = seedData();
  const people = await readImportFile("t.xlsx", await buildExcel(employeeTemplate(data)));
  assert.deepEqual(importEmployees(data, people, "add-update").results.map((r) => r.action), ["add"]);
  const punches = await readImportFile("t.xlsx", await buildExcel(attendanceTemplate(data)));
  assert.ok(importAttendance(data, punches, "overwrite").results.every((r) => r.action !== "error"));
});

// A past working day in May 2026 with a clean slate for the first employee.
const correctionSetup = () => {
  const data = seedData();
  const employeeId = data.employees[0].id;
  data.leaves = [];
  data.events = [];
  const date = "2026-05-13";
  data.attendance = [{ employeeId, date, status: "Absent", note: "Machine offline", customValues: { x1: "keep" } }];
  const request = { id: "r1", employeeId, date, kind: "change", status: "Present", timingId: data.config.attendance.timings[0].id, checkIn: "09:40", checkOut: "18:20", remarks: "", state: "Pending", createdOn: "2026-05-14" };
  return { data, employeeId, date, request };
};
test("attendance correction requests follow the day and time rules", () => {
  const { data, request } = correctionSetup();
  const error = (change) => attendanceRequestError(data, { ...request, ...change });
  assert.equal(error({}), "");
  assert.match(error({ date: "2099-01-05" }), /employment|Future/);
  assert.match(error({ date: "2026-05-17" }), /non-working/); // Sunday
  assert.match(error({ date: "1990-01-01" }), /employment/);
  assert.match(error({ checkIn: "" }), /valid check-in/);
  assert.match(error({ checkIn: "19:00" }), /before check-out/);
  assert.equal(error({ status: "Absent", checkIn: undefined, checkOut: undefined }), "");
  assert.match(error({ kind: "delete", date: "2026-05-14" }), /no attendance/);
  data.attendanceRequests = [request];
  assert.equal(error({}), "");
  assert.match(error({ id: "r2" }), /already waiting/);
  data.leaves = [{ id: "l1", employeeId: request.employeeId, type: "Sick", start: request.date, end: request.date, reason: "x", status: "Approved" }];
  assert.match(error({}), /approved leave/);
});
test("attendance and payroll change only when a correction is approved", () => {
  const { data, employeeId, date, request } = correctionSetup();
  const before = payrollSourceKey(data, "2026-05");
  data.attendanceRequests = [request];
  assert.equal(payrollSourceKey(data, "2026-05"), before);
  const approved = approveAttendanceRequest(data, "r1");
  assert.notEqual(payrollSourceKey(approved, "2026-05"), before);
  assert.deepEqual(approved.attendance, [{ employeeId, date, status: "Present", timingId: request.timingId, checkIn: "09:40", checkOut: "18:20", note: "Machine offline", customValues: { x1: "keep" } }]);
  assert.equal(approved.attendanceRequests[0].state, "Approved");
  assert.throws(() => approveAttendanceRequest(approved, "r1"), /no longer pending/);
  assert.throws(() => rejectAttendanceRequest(approved, "r1"), /no longer pending/);

  const rejected = rejectAttendanceRequest(data, "r1");
  assert.equal(payrollSourceKey(rejected, "2026-05"), before);
  assert.equal(rejected.attendanceRequests[0].state, "Rejected");

  const removed = approveAttendanceRequest({ ...data, attendanceRequests: [{ ...request, kind: "delete" }] }, "r1");
  assert.equal(attendanceFor(removed, employeeId, date), "Unmarked");

  // Leave approved after the request was sent blocks the approval.
  const late = { ...data, leaves: [{ id: "l1", employeeId, type: "Sick", start: date, end: date, reason: "x", status: "Approved" }] };
  assert.throws(() => approveAttendanceRequest(late, "r1"), /approved leave/);
});
test("correction requests are optional, validated, saved in backups, and removed with the employee", () => {
  const data = seedData();
  assert.equal(data.attendanceRequests, undefined);
  assertValidData(data);
  const employeeId = data.employees[0].id;
  const request = { ...correctionSetup().request, employeeId };
  const withRequest = { ...data, attendanceRequests: [request] };
  assertValidData(withRequest);
  const restored = migrateData(JSON.parse(JSON.stringify(withRequest)));
  assertValidData(restored);
  assert.deepEqual(restored.attendanceRequests, [request]);
  for (const bad of [{ employeeId: "nobody" }, { state: "Maybe" }, { checkIn: "25:00" }, { date: "soon" }])
    assert.throws(() => assertValidData({ ...withRequest, attendanceRequests: [{ ...request, ...bad }] }), /attendance requests/);
  assert.throws(() => assertValidData({ ...withRequest, attendanceRequests: [request, request] }), /attendance requests/);
  assert.deepEqual(deleteEmployee(withRequest, employeeId).attendanceRequests, []);
});

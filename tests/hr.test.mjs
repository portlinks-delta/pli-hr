import test from "node:test";
import assert from "node:assert/strict";
import { assertValidData, migrateData, workingDates, payday, payrollIssues, payrollSourceKey, customValuesError, customSnapshot, fieldValueLabel, deleteCustomField, dropdownOptionUsage, normalizeNames, deleteEmployee, PLI_ATTENDANCE_TIMINGS, attendanceTimingFor, attendancePunctuality, attendanceWorkMinutes, formatDuration, asDate } from '../lib/hr.ts';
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

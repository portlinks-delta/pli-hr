import test from "node:test";
import assert from "node:assert/strict";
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

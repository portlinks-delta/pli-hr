import test from "node:test";
import assert from "node:assert/strict";
import {
  assertValidData, deleteEmployee, extraPaySummary, importPayrollAdjustments, makePayroll, migrateData, netPay,
  payrollIssues, payrollSourceKey, payrollTemplate, seedData, storedFileIds, workingDates,
} from "../lib/hr.ts";

const MONTHS = ["2026-05", "2026-06", "2026-07"];
function oneEmployee(extraPay) {
  const data = seedData();
  data.employees = [{ ...data.employees[0], joined: "2020-01-01", salary: 26000, componentValues: {} }];
  data.payrolls = []; data.leaves = []; data.events = [];
  data.attendance = MONTHS.flatMap((m) => workingDates(data, m)).map((date) => ({ employeeId: data.employees[0].id, date, status: "Present" }));
  if (extraPay) data.extraPay = extraPay;
  return data;
}
const base = { employeeId: "EMP-001", month: "2026-06", months: 1, note: "", status: "Approved", createdOn: "2026-05-20" };
const claim = (o = {}) => ({ ...base, id: "c1", kind: "reimbursement", type: "Travel", amount: 1500, bill: { date: "2026-05-18", fileName: "taxi.pdf", size: 2048 }, ...o });
const bonus = (o = {}) => ({ ...base, id: "o1", kind: "one-time", type: "Incentive", amount: 5000, ...o });
const advance = (o = {}) => ({ ...base, id: "a1", kind: "advance", type: "Salary advance", amount: 10000, months: 3, ...o });
const item = (run, id) => run.rows[0].items.find((i) => i.componentId === `extra-${id}`);
const finalize = (data, month) => {
  data.payrolls = [...data.payrolls.filter((p) => p.month !== month), { ...makePayroll(data, month), status: "Finalized", finalizedAt: "2026-07-01" }];
};
const state = (data, i = 0) => extraPaySummary(data, data.extraPay[i]).state;

test("approved claims and one-time payments are paid once, and reopening undoes it", () => {
  const data = oneEmployee([claim(), bonus(), claim({ id: "c2", status: "Pending" }), claim({ id: "c3", status: "Rejected" })]);
  assert.deepEqual(makePayroll(data, "2026-05").rows[0].items, []);
  const june = makePayroll(data, "2026-06");
  assert.deepEqual(june.rows[0].items.map((i) => [i.name, i.kind, i.amount]), [["Reimbursement: Travel", "earning", 1500], ["One-time payment: Incentive", "earning", 5000]]);
  assert.equal(netPay(june.rows[0]), 32500);
  data.payrolls = [june];
  assert.doesNotThrow(() => assertValidData(data));
  assert.equal(state(data), "Approved"); // a draft pays nothing
  finalize(data, "2026-06");
  assert.equal(state(data), "Paid");
  assert.deepEqual(makePayroll(data, "2026-07").rows[0].items, []);
  data.payrolls[0].status = "Draft";
  assert.equal(state(data), "Approved");
});
test("a draft made before another month paid the claim must be recalculated", () => {
  const data = oneEmployee([claim()]);
  const july = makePayroll(data, "2026-07");
  assert.equal(item(july, "c1").amount, 1500);
  finalize(data, "2026-06");
  assert.notEqual(july.sourceKey, payrollSourceKey(data, "2026-07"));
});
test("claims are not reduced by absence, and advances are not taken from them", () => {
  const data = oneEmployee([claim(), advance({ months: 1 })]);
  data.attendance = data.attendance.map((a) => ({ ...a, status: "Absent" }));
  const run = makePayroll(data, "2026-06");
  assert.equal(item(run, "c1").amount, 1500);
  assert.equal(item(run, "a1").amount, 0);
  assert.equal(netPay(run.rows[0]), 1500);
});
test("an advance is recovered in instalments until nothing is left", () => {
  const data = oneEmployee([advance({ month: "2026-05" })]);
  for (const [month, taken, left] of [["2026-05", 3334, 6666], ["2026-06", 3334, 3332], ["2026-07", 3332, 0]]) {
    assert.equal(item(makePayroll(data, month), "a1").amount, taken);
    finalize(data, month);
    assert.equal(extraPaySummary(data, data.extraPay[0]).outstanding, left);
  }
  assert.equal(state(data), "Recovered");
  assert.equal(item(makePayroll(data, "2026-08"), "a1"), undefined);
});
test("payroll cannot recover more than the advance", () => {
  const data = oneEmployee([advance()]);
  const run = makePayroll(data, "2026-06");
  assert.ok(!payrollIssues(data, run).some((i) => /advance/.test(i)));
  item(run, "a1").amount = 10001;
  assert.ok(payrollIssues(data, run).some((i) => /salary advance recovery/.test(i)));
});
test("two claims of one type stay separate through the payroll Excel import", () => {
  const data = oneEmployee([claim(), claim({ id: "c2", amount: 700 })]);
  const run = makePayroll(data, "2026-06");
  data.payrolls = [run];
  const [headers, ...rows] = payrollTemplate(data, "2026-06").map((r) => r.map(String));
  const out = importPayrollAdjustments(data, { headers, rows, lines: rows.map((_, i) => i + 2) }, "2026-06");
  assert.deepEqual(out.results.map((r) => r.action), ["update"]);
  assert.deepEqual(out.data.payrolls[0].rows[0].items, run.rows[0].items);
});
test("records are optional, checked, and removed with the employee", () => {
  const plain = oneEmployee();
  assert.equal(plain.extraPay, undefined);
  assert.equal(payrollSourceKey(plain, "2026-06"), payrollSourceKey({ ...plain, extraPay: [] }, "2026-06"));
  const data = oneEmployee([claim(), advance(), bonus()]);
  assert.deepEqual(migrateData(JSON.parse(JSON.stringify(data))).extraPay, data.extraPay);
  assert.deepEqual(storedFileIds(data).filter((id) => ["c1", "a1", "o1"].includes(id)), ["c1"]);
  assert.deepEqual(deleteEmployee(data, "EMP-001").extraPay, []);
  for (const bad of [
    claim({ bill: undefined }), claim({ bill: { date: "2026-02-31", fileName: "a.pdf", size: 1 } }), claim({ bill: { date: "2026-05-01", fileName: "a.exe", size: 1 } }),
    claim({ amount: 0 }), claim({ amount: 1.5 }), claim({ months: 2 }), claim({ type: "Bonus" }), claim({ kind: "toString" }), claim({ employeeId: "x" }),
    claim({ status: "Paid" }), claim({ month: "2026-13" }), advance({ months: 25 }), bonus({ bill: claim().bill }), bonus({ id: "a1" }),
  ])
    assert.throws(() => assertValidData({ ...data, extraPay: [bad, advance()] }), /Invalid reimbursement/);
});

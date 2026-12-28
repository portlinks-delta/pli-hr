import test from "node:test";
import assert from "node:assert/strict";
import {
  approverBlock, assertValidData, attendanceWorkMinutes, canDecide, decideRequest, DEFAULT_ROWS, deleteEmployee,
  fillFromCtc, finalizePayroll, gatePayrollEdits, gateSalaryChanges, importEmployees, isWorkingDay, kycError, lastMonth, makePayroll,
  migrateData, netPay, normalizeNames, payrollSourceKey, punch, requestFinalize, saveStructure, seedData, structureError, structureRows,
  today, withdrawRequest, workflowError, workingDates,
} from "../lib/hr.ts";

const ok = (data) => { assertValidData(data); assert.doesNotThrow(() => migrateData(JSON.parse(JSON.stringify(data)))); return data; };
/** Seed data where today is a clear working day for the first employee. */
function openToday() {
  const data = seedData();
  data.config.attendance.workdays = [0, 1, 2, 3, 4, 5, 6];
  data.events = [];
  const id = data.employees[0].id;
  data.leaves = data.leaves.filter((l) => l.employeeId !== id);
  data.attendance = data.attendance.filter((a) => !(a.employeeId === id && a.date === today()));
  return { data, id };
}
const recordOf = (data, id, date = today()) => data.attendance.find((a) => a.employeeId === id && a.date === date);
const withFlow = (data, kind, levels) => ({ ...data, config: { ...data.config, workflows: { ...data.config.workflows, [kind]: levels } } });
/** Last month's payroll as a clean draft with nothing left to fix. */
function draftRun() {
  let data = seedData();
  const month = lastMonth();
  data.payrolls = data.payrolls.filter((p) => p.month !== month);
  const run = makePayroll(data, month);
  data = { ...data, payrolls: [...data.payrolls, run] };
  return { data, run };
}
const editBonus = (data, runId, employeeId, bonus) => ({ ...data, payrolls: data.payrolls.map((p) => p.id === runId ? { ...p, rows: p.rows.map((r) => r.employeeId === employeeId ? { ...r, bonus } : r) } : p) });

test("punches save the actual time today and shift times on earlier days", () => {
  const { data, id } = openToday();
  assert.throws(() => punch(data, id, today(), "out", { time: "18:00" }), /Check in before/);
  const inside = ok(punch(data, id, today(), "in", { time: "09:07" }));
  assert.equal(recordOf(inside, id).checkIn, "09:07");
  assert.equal(recordOf(inside, id).checkOut, "");
  assert.equal(recordOf(inside, id).timingId, "shift-9-6");
  assert.equal(attendanceWorkMinutes(recordOf(inside, id), data.config.attendance.timings[1]), null);
  assert.throws(() => punch(inside, id, today(), "out", { time: "09:00" }), /before check-in/);
  const out = ok(punch(inside, id, today(), "out", { time: "18:42" }));
  assert.equal(recordOf(out, id).checkOut, "18:42");
  assert.equal(recordOf(out, id).checkIn, "09:07");
  const day = workingDates(data, lastMonth())[0];
  const past = punch(data, id, day, "in", { timingId: "shift-8-5", time: "23:00" });
  assert.deepEqual([recordOf(past, id, day).checkIn, recordOf(past, id, day).checkOut], ["08:00", "17:00"]);
  assert.throws(() => punch({ ...data, config: { ...data.config, attendance: { ...data.config.attendance, workdays: [(new Date(`${today()}T12:00:00`).getDay() + 1) % 7] } } }, id, today(), "in"), /non-working/);
});

test("a CTC splits exactly, with rounding and fixed amounts in Special Allowance", () => {
  const data = seedData();
  assert.equal(structureError(data, 50, DEFAULT_ROWS), "");
  assert.match(structureError(data, 60, DEFAULT_ROWS), /110%/);
  assert.match(structureError(data, 40, DEFAULT_ROWS), /90%/);
  assert.match(structureError(data, 50, [...DEFAULT_ROWS, { name: "Deduction", method: "fixed", value: 1, taxable: "Yes" }]), /already a deduction/);
  const saved = ok(saveStructure(data, 50, [...DEFAULT_ROWS, { name: "PF", method: "fixed", value: 1800, taxable: "No" }]));
  const id = (name) => saved.config.payroll.items.find((i) => i.name === name).id;
  for (const ctc of [1000003, 600000, 777777]) {
    const { salary, componentValues } = fillFromCtc(saved, ctc, { "pay-allowance": 8000, "pay-deduction": 2500 });
    const { "pay-deduction": deduction, ...earnings } = componentValues;
    assert.equal(deduction, 2500);
    assert.equal(earnings["pay-allowance"], undefined);
    assert.equal(salary + Object.values(earnings).reduce((s, n) => s + n, 0), Math.round(ctc / 12));
    assert.equal(componentValues[id("PF")], 1800);
  }
  assert.throws(() => fillFromCtc(saved, 1200), /fixed amounts/);
  assert.throws(() => fillFromCtc(data, 600000), /Save a CTC structure/);
  assert.equal(structureRows(saved).filter((r) => r.custom).map((r) => r.name).join(), "PF");
});

test("saving a CTC structure leaves drafts current and salaries unchanged", () => {
  const { data, run } = draftRun();
  const saved = saveStructure(data, 50, DEFAULT_ROWS);
  assert.equal(payrollSourceKey(saved, run.month), run.sourceKey);
  assert.deepEqual(normalizeNames(saved).employees, normalizeNames(data).employees);
  assert.deepEqual(makePayroll(saved, run.month).rows, run.rows);
});

test("data saved before these features loads unchanged, and unfinished employees stay out of payroll", () => {
  const data = seedData();
  const loaded = migrateData(JSON.parse(JSON.stringify(data)));
  for (const key of ["approvals", "employeeDrafts"]) assert.equal(key in loaded, false);
  const draft = { ...data.employees[0], id: "draft-e", name: "", email: "half" };
  const withDraft = ok({ ...data, employeeDrafts: [{ id: "d1", savedOn: today(), employee: draft }] });
  assert.equal(makePayroll(withDraft, lastMonth()).rows.length, makePayroll(data, lastMonth()).rows.length);
  assert.throws(() => assertValidData({ ...data, employeeDrafts: [{ id: "d1" }] }), /drafts/);
  assert.throws(() => assertValidData({ ...data, approvals: [{ id: "x" }] }), /approval/);
  assert.equal(kycError({ status: "Verified", verifiedOn: "2026-01-02", note: "" }), "");
  assert.match(kycError({ status: "Verified", verifiedOn: "", note: "" }), /date/);
});

test("employment type is imported, and blank keeps the current value", () => {
  const data = seedData();
  const table = (type) => ({ headers: ["Employee number", "Name", "Email", "Employment type"], rows: [[data.employees[0].code, "", "", type]], lines: [2] });
  const run = (d, type) => importEmployees(d, table(type), "add-update");
  const part = run(data, "part time").data;
  assert.equal(part.employees[0].employmentType, "Part-time");
  assert.equal(run(part, "").data.employees[0].employmentType, "Part-time");
  assert.equal(run(data, "casual").results[0].action, "error");
});

test("finalizing waits for every level, in order", () => {
  const { data: base, run } = draftRun();
  const [a, b, c, d] = base.employees.map((e) => e.id);
  assert.equal(requestFinalize(base, run.id, a).payrolls.at(-1).status, "Finalized");
  const levels = [{ approverIds: [a, b, c], min: 2 }, { approverIds: [d], min: 1 }];
  assert.equal(workflowError(base, levels), "");
  assert.match(workflowError(base, [{ approverIds: [a], min: 2 }]), /between 1 and 1/);
  let data = ok(requestFinalize(withFlow(base, "finalize-payroll", levels), run.id, a));
  const id = data.approvals[0].id;
  const status = () => data.payrolls.find((p) => p.id === run.id).status;
  assert.throws(() => requestFinalize(data, run.id, a), /already waiting/);
  assert.throws(() => gatePayrollEdits(data, editBonus(data, run.id, a, 5), run.id, a), /final approval/);
  assert.equal(canDecide(data.approvals[0], d), false);
  data = decideRequest(data, id, a, true);
  assert.throws(() => decideRequest(data, id, a, true), /not waiting/);
  data = decideRequest(data, id, b, true);
  assert.equal(status(), "Draft");
  assert.throws(() => decideRequest(data, id, c, true), /not waiting/);
  data = ok(decideRequest(data, id, d, true, "Fine"));
  assert.equal(status(), "Finalized");
  assert.equal(data.approvals[0].state, "Approved");
});

test("payroll edits apply on approval, and not when rejected, withdrawn, or outdated", () => {
  const { data: base, run } = draftRun();
  const [a, b] = base.employees.map((e) => e.id);
  const data = withFlow(base, "edit-payroll", [{ approverIds: [b], min: 1 }]);
  const sent = ok(gatePayrollEdits(data, editBonus(data, run.id, a, 900), run.id, a));
  const bonus = (d) => d.payrolls.find((p) => p.id === run.id).rows.find((r) => r.employeeId === a).bonus;
  const id = sent.approvals[0].id;
  assert.equal(bonus(sent), 0);
  assert.throws(() => finalizePayroll(sent, run.id), /edits are waiting/);
  assert.throws(() => gatePayrollEdits(sent, editBonus(sent, run.id, a, 5), run.id, a), /already waiting/);
  assert.equal(bonus(ok(decideRequest(sent, id, b, true))), 900);
  const rejected = decideRequest(sent, id, b, false);
  assert.deepEqual([bonus(rejected), rejected.approvals[0].state], [0, "Rejected"]);
  assert.throws(() => withdrawRequest(sent, id, b), /Only the person/);
  assert.equal(withdrawRequest(sent, id, a).approvals[0].state, "Withdrawn");
  assert.throws(() => decideRequest(editBonus(sent, run.id, a, 1), id, b, true), /changed after/);
  assert.equal(gatePayrollEdits(data, data, run.id, a).approvals, undefined);
});

test("salary changes wait for approval while other details save", () => {
  const base = normalizeNames(seedData());
  const [a, b] = base.employees.map((e) => e.id);
  const data = withFlow(base, "salary-revision", [{ approverIds: [b], min: 1 }]);
  const raise = (d) => ({ ...d, employees: d.employees.map((e) => e.id === a ? { ...e, name: "New Name", salary: 99000, ctc: 1500000 } : e) });
  assert.equal(gateSalaryChanges(base, raise(base), a).employees[0].salary, 99000);
  const sent = ok(gateSalaryChanges(data, raise(data), a));
  assert.deepEqual([sent.employees[0].name, sent.employees[0].salary, sent.employees[0].ctc], ["New Name", base.employees[0].salary, undefined]);
  const id = sent.approvals[0].id;
  const done = ok(decideRequest(sent, id, b, true));
  assert.deepEqual([done.employees[0].salary, done.employees[0].ctc, done.employees[0].name], [99000, 1500000, "New Name"]);
  const moved = { ...sent, employees: sent.employees.map((e) => e.id === a ? { ...e, salary: 1 } : e) };
  assert.throws(() => decideRequest(moved, id, b, true), /changed after/);
  const added = { ...data, employees: [...data.employees, { ...data.employees[0], id: "new", code: "N1", email: "n@x.co" }] };
  assert.equal(gateSalaryChanges(data, added, a), added);
  assert.match(approverBlock(sent, b), /Salary Revision/);
  assert.equal(approverBlock(sent, a), "");
  assert.deepEqual(ok(deleteEmployee(sent, a)).approvals, []);
});

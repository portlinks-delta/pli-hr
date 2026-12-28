import test from "node:test";
import assert from "node:assert/strict";
import {
  approveAttendanceRequest, assertValidData, attendanceFor, attendanceMode, deleteEmployee, lastMonth, lastSync, machinesOf, migrateData,
  payrollSourceKey, punch, punchesFor, samplePunches, seedData, setAttendanceMode, syncMachines, today, workingDates,
} from "../lib/hr.ts";

const ok = (data) => { assertValidData(data); assert.doesNotThrow(() => migrateData(JSON.parse(JSON.stringify(data)))); return data; };
const day = workingDates(seedData(), lastMonth())[3];
const recordOf = (data, id, date = day) => data.attendance.find((a) => a.employeeId === id && a.date === date);
/** Seed data with nobody marked on the test day. */
function blankDay(date = day) {
  const data = seedData();
  data.leaves = [];
  data.attendance = data.attendance.filter((a) => a.date !== date);
  return data;
}
const at = (employeeId, times, date = day, machineId = "machine-blr-1") => times.map((time) => ({ machineId, employeeId, date, time }));

test("attendance comes from the machine unless Manual is chosen, including for old data", () => {
  const old = seedData();
  assert.equal(old.config.attendance.mode, undefined);
  assert.equal(attendanceMode(migrateData(JSON.parse(JSON.stringify(old)))), "machine");
  assert.equal(attendanceMode(ok(setAttendanceMode(old, "manual"))), "manual");
  assert.throws(() => assertValidData(setAttendanceMode(old, "other")), /attendance mode/);
  assert.throws(() => assertValidData({ ...old, machinePunches: at("nobody", ["09:00"]) }), /machine punches/);
});

test("the first punch is the check-in and the last is the check-out", () => {
  const data = blankDay();
  const punches = [...at("EMP-001", ["18:05", "08:57", "13:00", "13:40"]), ...at("EMP-004", ["10:02"])];
  const result = syncMachines(data, day, { punches });
  ok(result.data);
  assert.deepEqual([result.added, result.updated, result.kept], [2, 0, 0]);
  assert.equal(result.noPunch, data.employees.length - 2);
  const many = recordOf(result.data, "EMP-001");
  assert.deepEqual([many.checkIn, many.checkOut, many.timingId, many.status, many.source], ["08:57", "18:05", "shift-9-6", "Present", "machine"]);
  assert.equal(recordOf(result.data, "EMP-004").checkOut, "");
  assert.equal(attendanceFor(result.data, "EMP-002", day), "Unmarked");
  assert.deepEqual(punchesFor(result.data, "EMP-001", day).map((p) => p.time), ["08:57", "13:00", "13:40", "18:05"]);
});

test("today, someone back from lunch is still inside", () => {
  const data = blankDay(today());
  data.config.attendance.workdays = [0, 1, 2, 3, 4, 5, 6];
  data.events = [];
  const punches = at("EMP-001", ["09:00", "13:00", "13:45", "18:00"], today());
  const out = (time) => recordOf(ok(syncMachines(data, today(), { time, punches }).data), "EMP-001", today()).checkOut;
  assert.equal(out("10:00"), "");
  assert.equal(out("13:10"), "13:00");
  assert.equal(out("14:00"), "");
  assert.equal(out("18:30"), "18:00");
});

test("a sync never changes entries made by hand, and repeating it changes nothing", () => {
  const first = syncMachines(blankDay(), day);
  assert.ok(first.added > 0 && first.noPunch > 0);
  const again = syncMachines(first.data, day);
  assert.deepEqual([again.added, again.updated], [0, 0]);
  assert.deepEqual(again.data.attendance, first.data.attendance);
  assert.deepEqual(again.data.machinePunches, first.data.machinePunches);
  const id = first.data.attendance.find((a) => a.date === day).employeeId;
  // Both existing ways of changing a day by hand drop the machine mark.
  const byPunch = punch(first.data, id, day, "in", { timingId: "shift-10-7" });
  const request = { id: "r1", employeeId: id, date: day, kind: "change", status: "Absent", remarks: "Was away", state: "Pending", createdOn: today() };
  const byRequest = approveAttendanceRequest({ ...first.data, attendanceRequests: [request] }, "r1");
  for (const edited of [byPunch, byRequest]) {
    assert.equal(recordOf(edited, id).source, undefined);
    const synced = syncMachines(ok(edited), day);
    assert.equal(synced.kept, 1);
    assert.deepEqual(recordOf(synced.data, id), recordOf(edited, id));
    assert.ok(punchesFor(synced.data, id, day).length);
  }
});

test("a sync skips leave, holidays, remote staff, and offline machines", () => {
  const data = blankDay();
  data.leaves = [{ id: "l1", employeeId: "EMP-001", type: "Annual", typeId: "leave-annual", start: day, end: day, reason: "Away", status: "Approved" }];
  const punches = [...at("EMP-001", ["09:00"]), ...at("EMP-004", ["09:00"], day, "machine-blr-2")];
  const result = syncMachines(data, day, { punches });
  assert.equal(result.data.attendance.length, data.attendance.length);
  assert.equal(result.data.machinePunches.length, 0);
  assert.equal(machinesOf(result.data).find((m) => !m.online).lastSync, undefined);
  assert.match(lastSync(result.data), new RegExp(`^${today()}T`));
  assert.deepEqual(samplePunches(data, data.employees.find((e) => e.location === "Remote"), day), []);
  const holiday = { ...data, events: [{ id: "h", title: "Holiday", date: day, category: "Holiday", description: "" }] };
  assert.deepEqual(syncMachines(holiday, day).added, 0);
  const offline = { ...data, machines: machinesOf(data).map((m) => ({ ...m, online: false })) };
  assert.throws(() => syncMachines(offline, day), /No punch machine/);
});

test("the attendance source does not mark a payroll out of date, and punches go with the employee", () => {
  const data = seedData();
  const tagged = { ...data, attendance: data.attendance.map((a) => ({ ...a, source: "machine" })) };
  assert.equal(payrollSourceKey(tagged, lastMonth()), payrollSourceKey(data, lastMonth()));
  const synced = syncMachines(blankDay(), day).data;
  const id = synced.machinePunches[0].employeeId;
  assert.ok(!ok(deleteEmployee(synced, id)).machinePunches.some((p) => p.employeeId === id));
});

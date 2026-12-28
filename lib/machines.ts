import {
  hashText,
  timeMinutes,
  today,
  validDate,
  validTime,
  type Attendance,
  type Employee,
  type HRData,
} from "./domain.ts";
import { currentTime, nearestTiming } from "./punch.ts";
import { requestDayError } from "./requests.ts";

export type PunchMachine = {
  id: string;
  name: string;
  location: string;
  serial: string;
  online: boolean;
  /** India time, as YYYY-MM-DDTHH:MM. */
  lastSync?: string;
};
export type MachinePunch = {
  machineId: string;
  employeeId: string;
  date: string;
  time: string;
};
export type AttendanceMode = "machine" | "manual";

/** Sample devices, shown until a backend connects real ones. */
const SAMPLE_MACHINES: PunchMachine[] = [
  { id: "machine-blr-1", name: "Main entrance", location: "Bengaluru", serial: "PLI-BLR-0001", online: true },
  { id: "machine-mum-1", name: "Reception", location: "Mumbai", serial: "PLI-MUM-0001", online: true },
  { id: "machine-blr-2", name: "Back gate", location: "Bengaluru", serial: "PLI-BLR-0002", online: false },
];

export function attendanceMode(data: HRData): AttendanceMode {
  return data.config.attendance.mode ?? "machine";
}
export function setAttendanceMode(data: HRData, mode: AttendanceMode): HRData {
  return {
    ...data,
    config: {
      ...data.config,
      attendance: { ...data.config.attendance, mode },
    },
  };
}
export function machinesOf(data: HRData) {
  return data.machines ?? SAMPLE_MACHINES;
}
/** An employee's original machine punches for a day, earliest first. */
export function punchesFor(data: HRData, employeeId: string, date: string) {
  return (data.machinePunches ?? [])
    .filter((p) => p.employeeId === employeeId && p.date === date)
    .sort((a, b) => a.time.localeCompare(b.time));
}
/** The most recent sync of any machine. */
export function lastSync(data: HRData) {
  return machinesOf(data)
    .map((m) => m.lastSync ?? "")
    .sort()
    .at(-1)!;
}

const clock = (minutes: number) => {
  const m = Math.min(23 * 60 + 59, Math.max(0, minutes));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** Made-up punches for one person and day. Always the same for the same day. */
export function samplePunches(
  data: HRData,
  employee: Employee,
  date: string,
): MachinePunch[] {
  // Remote staff have no machine to punch on.
  if (employee.location === "Remote") return [];
  const machines = machinesOf(data);
  const seed = Number(hashText(`${employee.id}:${date}`).split("-")[1]);
  const near = machines.filter((m) => m.location === employee.location);
  const here = near.length ? near : machines.slice(0, 1);
  // Most people use the first machine at their location.
  const machine = seed % 8 === 0 ? here.at(-1) : here[0];
  if (!machine || seed % 19 === 0) return [];
  const timings = data.config.attendance.timings;
  const shift = timings[(seed >>> 4) % timings.length];
  const start = timeMinutes(shift.start) - 8 + ((seed >>> 8) % 25);
  const end = timeMinutes(shift.end) + ((seed >>> 12) % 20);
  const lunch = Math.round((start + end) / 2);
  // Now and then someone forgets to punch out.
  const times =
    seed % 11 === 0 ? [start] : [start, lunch - 20, lunch + 25, end];
  return times.map((t) => ({
    machineId: machine.id,
    employeeId: employee.id,
    date,
    time: clock(t),
  }));
}

export type SyncResult = {
  data: HRData;
  added: number;
  updated: number;
  /** Marked by hand, so left alone. */
  kept: number;
  noPunch: number;
};

/**
 * Collects a day's punches from the connected machines and marks attendance.
 * Records made by hand are never changed, and a day without punches stays
 * unmarked, because an absence cuts pay.
 */
export function syncMachines(
  data: HRData,
  date: string,
  options: { time?: string; punches?: MachinePunch[] } = {},
): SyncResult {
  const live = date === today();
  const now = options.time ?? currentTime();
  const machines = machinesOf(data);
  const online = new Set(machines.filter((m) => m.online).map((m) => m.id));
  if (!online.size) throw new Error("No punch machine is connected.");
  const staff = data.employees.filter((e) => !requestDayError(data, e.id, date));
  const staffIds = new Set(staff.map((e) => e.id));
  const key = (p: MachinePunch) =>
    `${p.machineId}:${p.employeeId}:${p.date}:${p.time}`;
  const known = new Set((data.machinePunches ?? []).map(key));
  const incoming = (
    options.punches ?? staff.flatMap((e) => samplePunches(data, e, date))
  ).filter((p) => {
    if (
      p.date !== date ||
      !online.has(p.machineId) ||
      !staffIds.has(p.employeeId) ||
      (live && p.time > now) ||
      known.has(key(p))
    )
      return false;
    known.add(key(p));
    return true;
  });
  const next: HRData = {
    ...data,
    machines: machines.map((m) =>
      m.online ? { ...m, lastSync: `${today()}T${now}` } : m,
    ),
    machinePunches: [...(data.machinePunches ?? []), ...incoming],
  };
  const result = { added: 0, updated: 0, kept: 0, noPunch: 0 };
  const changed = new Map<string, Attendance>();
  for (const { id: employeeId } of staff) {
    const old = data.attendance.find(
      (a) => a.employeeId === employeeId && a.date === date,
    );
    if (old && old.source !== "machine") {
      result.kept++;
      continue;
    }
    const times = punchesFor(next, employeeId, date).map((p) => p.time);
    if (!times.length) {
      result.noPunch++;
      continue;
    }
    // Today, an odd number of punches means the person is still inside.
    const inside = times.length === 1 || (live && times.length % 2 === 1);
    const record: Attendance = {
      employeeId,
      date,
      status: "Present",
      timingId: nearestTiming(data, times[0]).id,
      checkIn: times[0],
      checkOut: inside ? "" : times.at(-1)!,
      note: old?.note ?? "",
      customValues: old?.customValues ?? {},
      source: "machine",
    };
    if (!old) result.added++;
    else if (
      old.status !== record.status ||
      old.timingId !== record.timingId ||
      old.checkIn !== record.checkIn ||
      old.checkOut !== record.checkOut
    )
      result.updated++;
    else continue;
    changed.set(employeeId, record);
  }
  next.attendance = [
    ...data.attendance.filter(
      (a) => a.date !== date || !changed.has(a.employeeId),
    ),
    ...changed.values(),
  ];
  return { data: next, ...result };
}

const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const filled = (v: unknown) => typeof v === "string" && v.length > 0;

export function isPunchMachine(v: unknown): v is PunchMachine {
  if (!record(v)) return false;
  const [day, time] =
    typeof v.lastSync === "string" ? v.lastSync.split("T") : [];
  return (
    [v.id, v.name, v.location, v.serial].every(filled) &&
    typeof v.online === "boolean" &&
    (v.lastSync === undefined || (validDate(day) && validTime(time)))
  );
}
export function isMachinePunch(v: unknown): v is MachinePunch {
  return (
    record(v) &&
    filled(v.machineId) &&
    filled(v.employeeId) &&
    validDate(v.date) &&
    validTime(v.time)
  );
}

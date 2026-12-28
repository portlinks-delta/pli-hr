import {
  attendanceFor,
  attendanceTimingFor,
  timeMinutes,
  today,
  type Attendance,
  type HRData,
} from "./domain.ts";
import { requestDayError } from "./requests.ts";

/** The time now in India, as HH:MM. */
export function currentTime() {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
}

/** The shift whose start is closest to a time. */
export function nearestTiming(data: HRData, time: string) {
  const gap = (start: string) =>
    Math.abs(timeMinutes(start) - timeMinutes(time));
  return [...data.config.attendance.timings].sort(
    (a, b) => gap(a.start) - gap(b.start),
  )[0];
}

/**
 * Checks an employee in or out. Today saves the actual time. An earlier day
 * has no actual time to record, so it uses the shift's times.
 */
export function punch(
  data: HRData,
  employeeId: string,
  date: string,
  action: "in" | "out",
  options: { timingId?: string; time?: string } = {},
): HRData {
  const problem = requestDayError(data, employeeId, date);
  if (problem) throw new Error(problem);
  const live = date === today();
  const time = options.time ?? currentTime();
  const old = data.attendance.find(
    (a) => a.employeeId === employeeId && a.date === date,
  );
  const worked = ["Present", "Remote"].includes(
    attendanceFor(data, employeeId, date),
  );
  const timing =
    data.config.attendance.timings.find((t) => t.id === options.timingId) ??
    (worked ? attendanceTimingFor(data, old) : nearestTiming(data, time));
  const record: Attendance = {
    employeeId,
    date,
    status: worked ? old!.status : "Present",
    timingId: timing.id,
    note: old?.note ?? "",
    customValues: old?.customValues ?? {},
  };
  if (action === "in") {
    record.checkIn = live ? time : timing.start;
    // Blank means still at work.
    record.checkOut = live ? "" : timing.end;
  } else {
    if (live && (!worked || !old?.checkIn))
      throw new Error("Check in before checking out.");
    record.checkIn = (worked && old?.checkIn) || timing.start;
    record.checkOut = live ? time : timing.end;
    if (timeMinutes(record.checkOut) < timeMinutes(record.checkIn))
      throw new Error("Check-out cannot be before check-in.");
  }
  return {
    ...data,
    attendance: [...data.attendance.filter((a) => a !== old), record],
  };
}

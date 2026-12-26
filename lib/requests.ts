import {
  attendanceFor,
  isEmployed,
  isWorkingDay,
  timeMinutes,
  today,
  validDate,
  validTime,
  type AttendanceStatus,
  type HRData,
} from "./domain.ts";

/** An employee asking HR to correct one day. Attendance changes only on approval. */
export type AttendanceRequest = {
  id: string;
  employeeId: string;
  date: string;
  kind: "change" | "delete";
  status: Exclude<AttendanceStatus, "On leave">;
  timingId?: string;
  checkIn?: string;
  checkOut?: string;
  remarks: string;
  state: "Pending" | "Approved" | "Rejected";
  createdOn: string;
};
export const REQUEST_STATUSES = ["Present", "Remote", "Absent"] as const;

export function pendingRequests(data: HRData, employeeId?: string) {
  return (data.attendanceRequests ?? []).filter(
    (r) =>
      r.state === "Pending" && (!employeeId || r.employeeId === employeeId),
  );
}

/** Why a day cannot be corrected by request, or "". */
export function requestDayError(data: HRData, employeeId: string, date: string) {
  const employee = data.employees.find((e) => e.id === employeeId);
  if (!employee || !validDate(date) || !isEmployed(employee, date))
    return "Choose a date within the employment dates.";
  if (date > today()) return "Future attendance cannot be changed.";
  if (!isWorkingDay(data, date)) return "This is a holiday or non-working day.";
  if (attendanceFor(data, employeeId, date) === "On leave")
    return "This day has approved leave. Ask HR to change the leave first.";
  return "";
}

/** Checks a request against current data. Returns the first problem, or "". */
export function attendanceRequestError(data: HRData, request: AttendanceRequest) {
  const dayError = requestDayError(data, request.employeeId, request.date);
  if (dayError) return dayError;
  if (
    pendingRequests(data, request.employeeId).some(
      (r) => r.id !== request.id && r.date === request.date,
    )
  )
    return "A request for this day is already waiting for approval.";
  if (request.kind === "delete")
    return data.attendance.some(
      (a) => a.employeeId === request.employeeId && a.date === request.date,
    )
      ? ""
      : "There is no attendance to delete on this day.";
  if (request.status === "Absent") return "";
  if (!validTime(request.checkIn) || !validTime(request.checkOut))
    return "Enter valid check-in and check-out times.";
  if (timeMinutes(request.checkIn) >= timeMinutes(request.checkOut))
    return "Check-in must be before check-out.";
  return "";
}

/** Approves a pending request and applies it, after checking the latest data. */
export function approveAttendanceRequest(data: HRData, id: string): HRData {
  const request = data.attendanceRequests?.find((r) => r.id === id);
  if (!request || request.state !== "Pending")
    throw new Error("This request is no longer pending.");
  const error = attendanceRequestError(data, request);
  if (error) throw new Error(error);
  const { employeeId, date } = request;
  const old = data.attendance.find(
    (a) => a.employeeId === employeeId && a.date === date,
  );
  const others = data.attendance.filter((a) => a !== old);
  return {
    ...data,
    attendance:
      request.kind === "delete"
        ? others
        : [
            ...others,
            {
              employeeId,
              date,
              status: request.status,
              ...(request.status !== "Absent" && {
                timingId: request.timingId,
                checkIn: request.checkIn,
                checkOut: request.checkOut,
              }),
              note: request.remarks || old?.note || "",
              customValues: old?.customValues ?? {},
            },
          ],
    attendanceRequests: data.attendanceRequests!.map((r) =>
      r.id === id ? { ...r, state: "Approved" } : r,
    ),
  };
}

export function rejectAttendanceRequest(data: HRData, id: string): HRData {
  if (!pendingRequests(data).some((r) => r.id === id))
    throw new Error("This request is no longer pending.");
  return {
    ...data,
    attendanceRequests: data.attendanceRequests!.map((r) =>
      r.id === id ? { ...r, state: "Rejected" } : r,
    ),
  };
}

export function isAttendanceRequest(value: unknown): value is AttendanceRequest {
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  const time = (t: unknown) => t === undefined || validTime(t as string);
  return (
    typeof r.id === "string" &&
    !!r.id &&
    typeof r.employeeId === "string" &&
    validDate(r.date) &&
    validDate(r.createdOn) &&
    ["change", "delete"].includes(r.kind as string) &&
    (REQUEST_STATUSES as readonly unknown[]).includes(r.status) &&
    ["Pending", "Approved", "Rejected"].includes(r.state as string) &&
    typeof r.remarks === "string" &&
    r.remarks.length <= 500 &&
    (r.timingId === undefined || typeof r.timingId === "string") &&
    time(r.checkIn) &&
    time(r.checkOut)
  );
}

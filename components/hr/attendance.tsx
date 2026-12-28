"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Download,
  Plus,
  Pencil,
  Trash2,
  ListChecks,
  Settings2,
  LogIn,
  LogOut,
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { useHR } from "./provider";
import { downloadExcel } from "./excel";
import { BulkImport } from "./bulk-import";
import { CustomInputs, CustomValues } from "./custom-inputs";
import {
  customValuesError,
  customHeaders,
  customColumns,
  type FieldValues,
} from "@/lib/hr";
import { CheckField } from "./configuration";
import { PunchCount, PunchTimes, syncLabel } from "./machines";
import {
  PageHeading,
  PageTabs,
  Panel,
  Person,
  SearchInput,
  FilterSelect,
  PlainButton,
  DatePicker,
  Status,
  Empty,
  Modal,
  Field,
} from "./shared";
import {
  attendanceFor,
  attendanceMode,
  attendancePunctuality,
  attendanceTimingFor,
  attendanceWorkMinutes,
  can,
  dateRange,
  departmentNames,
  formatDuration,
  formatTime12h,
  holidayOn,
  isEmployed,
  isWorkingDay,
  lastSync,
  monthLabel,
  prettyDate,
  punch,
  setAttendanceMode,
  syncMachines,
  timeMinutes,
  today,
  validDate,
  validTime,
  workingDates,
  type AttendanceMode,
  type AttendanceStatus,
  attendanceTemplate,
  importAttendance,
} from "@/lib/hr";

function AttendanceForm({
  initial,
  close,
}: {
  initial?: { employeeId: string; date: string; status?: AttendanceStatus };
  close: () => void;
}) {
  const { data, update } = useHR();
  const timings = data.config.attendance.timings;
  const defaultTiming = attendanceTimingFor(data);
  const [employeeId, setEmployeeId] = useState(
    initial?.employeeId ??
      data.employees.find((e) => isEmployed(e, today()))?.id ??
      "",
  );
  const [date, setDate] = useState(initial?.date ?? today());
  const record = data.attendance.find(
    (a) => a.employeeId === employeeId && a.date === date,
  );
  const initialTiming = attendanceTimingFor(data, record);
  const [status, setStatus] = useState<AttendanceStatus>(
    initial?.status ??
      (record?.status === "On leave"
        ? "Present"
        : (record?.status ?? "Present")),
  );
  const [timingId, setTimingId] = useState(initialTiming.id);
  const [checkIn, setCheckIn] = useState(
    record?.checkIn ?? initialTiming.start,
  );
  const [checkOut, setCheckOut] = useState(
    record?.checkOut ?? initialTiming.end,
  );
  const [note, setNote] = useState(record?.note ?? "");
  const [customValues, setCustomValues] = useState<FieldValues>(
    record?.customValues ?? {},
  );
  useEffect(() => {
    if (initial) return;
    const current = data.attendance.find(
      (a) => a.employeeId === employeeId && a.date === date,
    );
    const nextTiming = attendanceTimingFor(data, current);
    setStatus(
      current?.status === "On leave"
        ? "Present"
        : (current?.status ?? "Present"),
    );
    setTimingId(nextTiming.id);
    setCheckIn(current?.checkIn ?? nextTiming.start);
    setCheckOut(current?.checkOut ?? nextTiming.end);
    setNote(current?.note ?? "");
    setCustomValues(current?.customValues ?? {});
  }, [date, employeeId, data, initial]);
  const selectedTiming =
    timings.find((t) => t.id === timingId) ?? defaultTiming;
  const punctuality = attendancePunctuality(
    { status, checkIn },
    selectedTiming,
  );
  const netMinutes = attendanceWorkMinutes(
    { status, checkIn, checkOut },
    selectedTiming,
  );
  const fromMachine = record?.source === "machine";
  // Notes and extra fields can change without replacing the machine's record.
  const corrected =
    fromMachine &&
    (status !== record.status ||
      timingId !== record.timingId ||
      checkIn !== record.checkIn ||
      checkOut !== record.checkOut);
  const [error, setError] = useState("");
  function handleTimingChange(nextId: string) {
    setTimingId(nextId);
    const next = timings.find((t) => t.id === nextId);
    if (next) {
      setCheckIn(next.start);
      setCheckOut(next.end);
    }
  }
  function handleStatusChange(nextStatus: AttendanceStatus) {
    setStatus(nextStatus);
    if (nextStatus !== "Absent") {
      if (!checkIn) setCheckIn(selectedTiming.start);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    const fieldError = customValuesError(
      data,
      "attendance",
      customValues,
      record?.customValues ?? {},
    );
    if (fieldError) return setError(fieldError);
    const employee = data.employees.find((e) => e.id === employeeId);
    if (!employee || !validDate(date) || !isEmployed(employee, date))
      return setError("Choose an employee and a date within their employment.");
    if (date > today()) return setError("Future attendance cannot be marked.");
    if (!isWorkingDay(data, date))
      return setError("This is a holiday or non-working day.");
    if (attendanceFor(data, employeeId, date) === "On leave")
      return setError(
        "This day has approved leave. Update the leave request first.",
      );
    if (status !== "Absent") {
      if (!validTime(checkIn))
        return setError("Enter a valid punch-in time.");
      if (checkOut ? !validTime(checkOut) : date !== today())
        return setError("Enter a valid check-out time.");
      if (checkOut && timeMinutes(checkIn) > timeMinutes(checkOut))
        return setError("Check-out time cannot be before punch-in time.");
    }
    if (corrected && (!note.trim() || note.trim() === record.note))
      return setError(
        "Add a reason in the note. This changes what the punch machine recorded.",
      );
    if (
      update((d) => {
        if (
          attendanceFor(d, employeeId, date) === "On leave" ||
          !isWorkingDay(d, date)
        )
          throw new Error("Attendance rules changed. Review this day again.");
        return {
          ...d,
          attendance: [
            ...d.attendance.filter(
              (a) => !(a.employeeId === employeeId && a.date === date),
            ),
            {
              employeeId,
              date,
              status,
              ...(status !== "Absent"
                ? { timingId, checkIn, checkOut }
                : {}),
              note: note.trim(),
              customValues,
              ...(fromMachine && !corrected && { source: "machine" as const }),
            },
          ],
        };
      })
    ) {
      toast.success("Attendance saved.");
      close();
    }
  }
  return (
    <form className="form-stack" onSubmit={submit}>
      {initial ? (
        <div className="info-strip">
          <span>{data.employees.find((e) => e.id === employeeId)?.name}</span>
          <span>{prettyDate(date)}</span>
        </div>
      ) : (
        <>
          <Field label="Employee">
            <FilterSelect
              label="Attendance employee"
              value={employeeId}
              onChange={setEmployeeId}
              options={[
                { value: "", label: "Choose employee" },
                ...data.employees.map((e) => ({ value: e.id, label: e.name })),
              ]}
            />
          </Field>
          <Field label="Date">
            <DatePicker label="Record date" value={date} onChange={setDate} />
          </Field>
        </>
      )}
      <Field label="Status">
        <FilterSelect
          label="Attendance status"
          value={status}
          onChange={(v) => handleStatusChange(v as AttendanceStatus)}
          options={["Present", "Remote", "Absent"]}
        />
      </Field>
      {status !== "Absent" && (
        <>
          <Field label="Shift timing">
            <FilterSelect
              label="Shift timing"
              value={timingId}
              onChange={handleTimingChange}
              options={timings.map((t) => ({ value: t.id, label: t.label }))}
            />
          </Field>
          <div className="form-grid">
            <Field label="Punch-in time">
              <Input
                aria-label="Punch-in time"
                type="time"
                required
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
              />
            </Field>
            <Field label="Check-out time">
              <Input
                aria-label="Check-out time"
                type="time"
                required={date !== today()}
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
              />
            </Field>
          </div>
          {punctuality && netMinutes !== null && (
            <div className="info-strip">
              <span>1h break · {formatDuration(netMinutes)} net work</span>
              <span
                className={`punctuality-badge ${
                  punctuality.label === "Late" ? "late" : "on-time"
                }`}
              >
                {punctuality.label === "Late"
                  ? `Late (${punctuality.lateMinutes}m)`
                  : "On time"}
              </span>
            </div>
          )}
        </>
      )}
      {fromMachine && (
        <div className="info-strip">
          <span>Recorded by the punch machine</span>
          <PunchTimes data={data} employeeId={employeeId} date={date} />
        </div>
      )}
      <Field label={corrected ? "Reason for the change" : "Note (optional)"}>
        <Textarea
          aria-label="Attendance note"
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <CustomInputs
        scope="attendance"
        values={customValues}
        onChange={setCustomValues}
      />
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="form-actions">
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button type="submit">Save attendance</Button>
      </div>
    </form>
  );
}

function BulkAttendance({
  ids: initialIds,
  start: initialStart,
  end: initialEnd,
  close,
}: {
  ids: string[];
  start: string;
  end: string;
  close: () => void;
}) {
  const { data, update } = useHR();
  const timings = data.config.attendance.timings;
  const defaultTiming = attendanceTimingFor(data);
  const [ids, setIds] = useState(initialIds);
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(initialEnd);
  const [status, setStatus] = useState<AttendanceStatus>("Present");
  const [timingId, setTimingId] = useState(defaultTiming.id);
  const [checkIn, setCheckIn] = useState(defaultTiming.start);
  const [checkOut, setCheckOut] = useState(defaultTiming.end);
  const [missingOnly, setMissingOnly] = useState(true);
  const [reason, setReason] = useState("");
  function handleTimingChange(nextId: string) {
    setTimingId(nextId);
    const next = timings.find((t) => t.id === nextId);
    if (next) {
      setCheckIn(next.start);
      setCheckOut(next.end);
    }
  }
  const [error, setError] = useState("");
  const range = dateRange(start, end);
  const targets = data.employees
    .filter((e) => ids.includes(e.id))
    .flatMap((e) =>
      range
        .filter(
          (day) =>
            day <= today() &&
            isWorkingDay(data, day) &&
            isEmployed(e, day) &&
            attendanceFor(data, e.id, day) !== "On leave" &&
            (!missingOnly || attendanceFor(data, e.id, day) === "Unmarked"),
        )
        .map((date) => ({ employeeId: e.id, date })),
    );
  const targetKeys = new Set(targets.map((t) => `${t.employeeId}:${t.date}`));
  const machineCount = data.attendance.filter(
    (a) =>
      a.source === "machine" && targetKeys.has(`${a.employeeId}:${a.date}`),
  ).length;
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!ids.length || !range.length || end > today())
      return setError(
        "Select employees and a valid date range on or before today (maximum 370 days).",
      );
    if (!targets.length)
      return setError(
        "No eligible entries to update. Approved leave, holidays, and non-working days are skipped.",
      );
    if (machineCount && !reason.trim())
      return setError("Add a reason for changing the punch machine's records.");
    const bulkTiming = timings.find((t) => t.id === timingId) ?? defaultTiming;
    if (status !== "Absent") {
      if (!validTime(checkIn))
        return setError("Enter a valid punch-in time.");
      if (timeMinutes(checkIn) >= timeMinutes(bulkTiming.end))
        return setError(
          "Punch-in time must be before the shift check-out time.",
        );
    }
    if (
      update((d) => {
        const fresh = targets.filter(
          (t) =>
            isWorkingDay(d, t.date) &&
            attendanceFor(d, t.employeeId, t.date) !== "On leave" &&
            (!missingOnly ||
              attendanceFor(d, t.employeeId, t.date) === "Unmarked"),
        );
        const keys = new Set(fresh.map((t) => `${t.employeeId}:${t.date}`));
        return {
          ...d,
          attendance: [
            ...d.attendance.filter(
              (a) => !keys.has(`${a.employeeId}:${a.date}`),
            ),
            ...fresh.map((t) => {
              const old = d.attendance.find(
                (a) => a.employeeId === t.employeeId && a.date === t.date,
              );
              return {
                ...t,
                status,
                ...(status !== "Absent"
                  ? { timingId, checkIn, checkOut: bulkTiming.end }
                  : {}),
                note:
                  old?.source === "machine" ? reason.trim() : (old?.note ?? ""),
                // Extra fields are edited per record; bulk marking keeps them.
                customValues: old?.customValues ?? {},
              };
            }),
          ],
        };
      })
    ) {
      toast.success(`${targets.length} attendance entries updated.`);
      close();
    }
  }
  return (
    <form className="form-stack" onSubmit={submit}>
      <div className="form-grid">
        <Field label="From">
          <DatePicker
            label="Bulk start date"
            value={start}
            onChange={setStart}
          />
        </Field>
        <Field label="To">
          <DatePicker label="Bulk end date" value={end} onChange={setEnd} />
        </Field>
      </div>
      <Field label="Mark as">
        <FilterSelect
          label="Bulk attendance status"
          value={status}
          onChange={(v) => setStatus(v as AttendanceStatus)}
          options={["Present", "Remote", "Absent"]}
        />
      </Field>
      {status !== "Absent" && (
        <>
          <Field label="Shift timing">
            <FilterSelect
              label="Bulk shift timing"
              value={timingId}
              onChange={handleTimingChange}
              options={timings.map((t) => ({ value: t.id, label: t.label }))}
            />
          </Field>
          <div className="form-grid">
            <Field label="Punch-in time">
              <Input
                aria-label="Bulk punch-in time"
                type="time"
                required
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
              />
            </Field>
            <Field label="Check-out time (shift end)">
              <Input
                aria-label="Bulk check-out time"
                type="time"
                readOnly
                value={timings.find((t) => t.id === timingId)?.end ?? checkOut}
              />
            </Field>
          </div>
        </>
      )}
      <CheckField
        label="Only fill missing attendance"
        checked={missingOnly}
        onChange={setMissingOnly}
      />
      {machineCount > 0 && (
        <Field label={`Reason for changing ${machineCount} machine records`}>
          <Textarea
            aria-label="Bulk reason"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
      )}
      <div className="bulk-employees">
        <CheckField
          label="Select all employees"
          checked={ids.length === data.employees.length && ids.length > 0}
          onChange={(checked) =>
            setIds(checked ? data.employees.map((e) => e.id) : [])
          }
        />
        {data.employees.map((e) => (
          <CheckField
            key={e.id}
            label={`${e.name} (${e.code ?? e.id})`}
            checked={ids.includes(e.id)}
            onChange={(checked) =>
              setIds(checked ? [...ids, e.id] : ids.filter((id) => id !== e.id))
            }
          />
        ))}
      </div>
      <div className="info-strip">
        {ids.length} employees selected · {targets.length} eligible entries
      </div>
      <p className="muted text-sm">
        Skips holidays, non-working days, approved leave, and dates outside
        employment. Turn off “Only fill missing attendance” to replace existing
        statuses.
      </p>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="form-actions">
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button type="submit">Apply attendance</Button>
      </div>
    </form>
  );
}

export function AttendancePage() {
  const { data, update } = useHR();
  const timings = data.config.attendance.timings;
  const [date, setDate] = useState(today());
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("All departments");
  const [timingFilter, setTimingFilter] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [quickEmployeeId, setQuickEmployeeId] = useState(
    () => data.employees.find((e) => isEmployed(e, today()))?.id ?? "",
  );
  const [quickTimingId, setQuickTimingId] = useState(() => timings[0]?.id ?? "");
  const [edit, setEdit] = useState<
    | { employeeId: string; date: string; status?: AttendanceStatus }
    | "new"
    | null
  >(null);
  const [remove, setRemove] = useState<{
    employeeId: string;
    date: string;
  } | null>(null);
  const [bulk, setBulk] = useState(false);
  const mode = attendanceMode(data);
  const manual = mode === "manual" && can("attendance.edit");
  function changeMode(next: AttendanceMode) {
    if (update((d) => setAttendanceMode(d, next))) {
      setSelected([]);
      toast.success(
        next === "machine"
          ? "Attendance now comes from the punch machines."
          : "Attendance is now marked by hand.",
      );
    }
  }
  function syncNow() {
    let summary = "";
    if (
      update((d) => {
        const result = syncMachines(d, date);
        summary = [
          `${result.added} added`,
          `${result.updated} updated`,
          `${result.kept} kept (marked by hand)`,
          `${result.noPunch} without a punch`,
        ].join(" · ");
        return result.data;
      })
    )
      toast.success("Punch machines synced.", { description: summary });
  }
  /** Machine records change only through the form, which asks for a reason. */
  function askReason(employeeId: string, status?: AttendanceStatus) {
    setEdit({ employeeId, date, status });
    toast.info("Add a reason to change a punch machine record.");
  }
  function quickMarkStatus(
    employeeId: string,
    nextStatus: AttendanceStatus,
    shiftId?: string,
  ) {
    if (date > today()) return toast.error("Future attendance cannot be marked.");
    if (!isWorkingDay(data, date))
      return toast.error("Sunday and holidays are non-working days.");
    if (attendanceFor(data, employeeId, date) === "On leave")
      return toast.error("This employee has approved leave on this date.");
    const existing = data.attendance.find(
      (a) => a.employeeId === employeeId && a.date === date,
    );
    if (existing?.source === "machine") {
      if (existing.status !== nextStatus) askReason(employeeId, nextStatus);
      return;
    }
    const fieldError = customValuesError(
      data,
      "attendance",
      existing?.customValues ?? {},
      existing?.customValues ?? {},
    );
    if (fieldError) {
      setEdit({ employeeId, date });
      return toast.info("Complete required extra fields for this record.");
    }
    const shift =
      timings.find((t) => t.id === (shiftId ?? existing?.timingId)) ?? timings[0];
    // Keep times that were really recorded.
    const checkIn = existing?.checkIn || shift.start;
    const checkOut = existing?.checkIn
      ? (existing.checkOut ?? shift.end)
      : shift.end;
    if (
      update((d) => ({
        ...d,
        attendance: [
          ...d.attendance.filter(
            (a) => !(a.employeeId === employeeId && a.date === date),
          ),
          {
            employeeId,
            date,
            status: nextStatus,
            ...(nextStatus !== "Absent"
              ? { timingId: shift.id, checkIn, checkOut }
              : {}),
            note: existing?.note ?? "",
            customValues: existing?.customValues ?? {},
          },
        ],
      }))
    ) {
      const empName = data.employees.find((e) => e.id === employeeId)?.name ?? "Employee";
      toast.success(
        nextStatus === "Absent"
          ? `${empName} marked Absent.`
          : `${empName} marked ${nextStatus} (${shift.label}).`,
      );
    }
  }
  function quickPunch(action: "in" | "out") {
    const emp = data.employees.find((e) => e.id === quickEmployeeId);
    if (!emp || !isEmployed(emp, date))
      return toast.error("Choose an active employee for this date.");
    const existing = data.attendance.find(
      (a) => a.employeeId === emp.id && a.date === date,
    );
    if (existing?.source === "machine") return askReason(emp.id);
    const values = existing?.customValues ?? {};
    if (customValuesError(data, "attendance", values)) {
      setEdit({ employeeId: emp.id, date });
      return toast.info("Complete required extra fields for this record.");
    }
    if (
      update((d) =>
        punch(d, emp.id, date, action, {
          // Checking out keeps the shift chosen at check-in.
          timingId: action === "in" ? quickTimingId : undefined,
        }),
      )
    )
      toast.success(`${emp.name} checked ${action}.`);
  }
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (validDate(params.get("date"))) setDate(params.get("date")!);
    if (params.get("employee")) setEmployeeFilter(params.get("employee")!);
  }, []);
  const eligible = data.employees.filter((e) => isEmployed(e, date));
  const filtered = eligible.filter((e) => {
    if (
      !`${e.name} ${e.code}`.toLowerCase().includes(search.toLowerCase()) ||
      (department !== "All departments" && e.department !== department) ||
      (employeeFilter !== "all" && e.id !== employeeFilter)
    )
      return false;
    if (timingFilter !== "all") {
      const st = attendanceFor(data, e.id, date);
      if (!["Present", "Remote"].includes(st)) return false;
      const rec = data.attendance.find(
        (a) => a.employeeId === e.id && a.date === date,
      );
      return attendanceTimingFor(data, rec).id === timingFilter;
    }
    return true;
  });
  const count = (status: AttendanceStatus) =>
    eligible.filter((e) => attendanceFor(data, e.id, date) === status).length;
  const bulkEnd = date > today() ? today() : date;
  const canEdit = (id: string, day: string) =>
    day <= today() &&
    isWorkingDay(data, day) &&
    attendanceFor(data, id, day) !== "On leave";
  const syncMonth = date.slice(0, 7);
  const syncWorkingDays = workingDates(data, syncMonth).filter(
    (day) => day <= today(),
  );
  const syncRequiredTotal = data.employees.reduce(
    (sum, e) => sum + syncWorkingDays.filter((day) => isEmployed(e, day)).length,
    0,
  );
  const syncRecordedTotal = data.employees.reduce(
    (sum, e) =>
      sum +
      syncWorkingDays.filter(
        (day) => isEmployed(e, day) && attendanceFor(data, e.id, day) !== "Unmarked",
      ).length,
    0,
  );
  const quickEmp =
    eligible.find((e) => e.id === quickEmployeeId) ?? eligible[0];
  const quickRecord = quickEmp
    ? data.attendance.find((a) => a.employeeId === quickEmp.id && a.date === date)
    : undefined;
  const quickStatus = quickEmp
    ? attendanceFor(data, quickEmp.id, date)
    : "Unmarked";
  const quickShift =
    timings.find((t) => t.id === (quickRecord?.timingId ?? quickTimingId)) ??
    timings[0];
  const quickPunctuality =
    quickStatus === "Present" || quickStatus === "Remote"
      ? attendancePunctuality(
          { status: quickStatus, checkIn: quickRecord?.checkIn ?? quickShift?.start },
          quickShift,
        )
      : null;
  // The next step gets the filled button.
  const checkedIn =
    ["Present", "Remote"].includes(quickStatus) && !!quickRecord?.checkIn;
  const needsMarking = date <= today() && isWorkingDay(data, date);
  const unmarked = needsMarking
    ? eligible.filter((e) => attendanceFor(data, e.id, date) === "Unmarked")
        .length
    : 0;
  const payrollMissing = syncRequiredTotal - syncRecordedTotal;
  // Columns that would only hold dashes are left out.
  const showNotes = filtered.some((e) => {
    const rec = data.attendance.find(
      (a) => a.employeeId === e.id && a.date === date,
    );
    return (
      !!rec?.note ||
      Object.values(rec?.customValues ?? {}).some((v) => v !== "")
    );
  });
  const showActions =
    manual ||
    filtered.some((e) => attendanceFor(data, e.id, date) === "On leave");
  function exportData() {
    downloadExcel(`attendance-${date}.xlsx`, [
      [
        "Employee number",
        "Name",
        "Department",
        "Date",
        "Status",
        "Shift timing",
        "Punch-in",
        "Check-out",
        "Break",
        "Net hours",
        "Punctuality",
        "Note",
        ...customHeaders(data, "attendance"),
      ],
      ...filtered.map((e) => {
        const st = attendanceFor(data, e.id, date);
        const rec = data.attendance.find(
          (a) => a.employeeId === e.id && a.date === date,
        );
        const hasTiming = ["Present", "Remote"].includes(st);
        const timing = hasTiming
          ? attendanceTimingFor(data, rec)
          : undefined;
        const checkIn = hasTiming
          ? rec?.checkIn || timing!.start
          : "";
        const checkOut = hasTiming ? (rec?.checkOut ?? timing!.end) : "";
        const punctuality = hasTiming
          ? attendancePunctuality({ status: st, checkIn }, timing)
          : null;
        const workMins = hasTiming
          ? attendanceWorkMinutes({ status: st, checkIn, checkOut }, timing)
          : null;
        return [
          e.code ?? e.id,
          e.name,
          e.department,
          date,
          st,
          timing?.label ?? "",
          checkIn,
          checkOut,
          hasTiming ? "1h" : "",
          workMins !== null ? formatDuration(workMins) : "",
          punctuality
            ? punctuality.label === "Late"
              ? `Late (${punctuality.lateMinutes}m)`
              : "On time"
            : "",
          rec?.note ?? "",
          ...customColumns(data, "attendance", rec?.customValues),
        ];
      }),
    ]);
  }
  return (
    <>
      <PageHeading
        title="Attendance"
        description="Track Mon–Sat attendance and sync directly into salary payouts."
      >
        <Link className="outline-link" href="/settings?tab=attendance">
          <Settings2 size={16} />
          Settings
        </Link>
        <Button variant="outline" onClick={exportData}>
          <Download size={16} />
          Export day
        </Button>
        {manual && (
          <>
            <BulkImport
              title="Import attendance"
              description="Upload a daily attendance sheet or a raw punch log from the biometric machine. Several punches for the same employee and day are merged: the earliest is the punch-in and the latest is the check-out."
              templateName="attendance-template.xlsx"
              template={attendanceTemplate}
              modes={[
                { value: "missing-only", label: "Keep it (fill missing days only)" },
                { value: "overwrite", label: "Replace it with the file" },
              ]}
              run={(d, table, mode) =>
                importAttendance(d, table, mode as "missing-only" | "overwrite")
              }
            />
            <Button onClick={() => setEdit("new")}>
              <Plus size={16} />
              Add record
            </Button>
          </>
        )}
      </PageHeading>
      <section className="quick-punch-card" aria-label="Attendance source">
        <div className="attendance-mode">
          {can("attendance.mode") && (
            <PageTabs
              variant="pill"
              label="Attendance mode"
              value={mode}
              onChange={(key) => changeMode(key as AttendanceMode)}
              tabs={[
                { key: "machine", label: "Punch machine" },
                { key: "manual", label: "Manual" },
              ]}
            />
          )}
          <p className="muted text-sm">
            {mode === "machine"
              ? "Recorded automatically. Switch to Manual to make changes."
              : "Marked by hand. A machine sync won't change your entries."}
          </p>
        </div>
        {mode === "machine" && (
          <div className="quick-punch-controls">
            <span className="muted text-sm">
              Last sync: {syncLabel(lastSync(data))}
            </span>
            <Button
              disabled={date > today() || !isWorkingDay(data, date)}
              onClick={syncNow}
            >
              <RefreshCw size={16} />
              Sync now
            </Button>
          </div>
        )}
        {manual && (
          <div className="quick-punch-row">
            <div className="quick-punch-info">
              <div className="quick-punch-title">
                <strong>
                  {date === today()
                    ? "Mark attendance for today"
                    : `Quick punch · ${prettyDate(date)}`}
                </strong>
                {quickStatus !== "Unmarked" ? (
                  <span className="quick-punch-status">
                    <Status value={quickStatus} />
                    {quickPunctuality?.label === "Late" && (
                      <span className="punctuality-badge late">
                        Late ({quickPunctuality.lateMinutes}m)
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="muted text-sm">Not marked yet</span>
                )}
              </div>
              <p className="muted text-sm">
                {date === today()
                  ? "Saves the current time."
                  : "This day has passed, so the shift times are saved."}
              </p>
            </div>
            <div className="quick-punch-controls">
              <FilterSelect
                label="Quick punch employee"
                value={quickEmp?.id ?? ""}
                onChange={(id) => {
                  setQuickEmployeeId(id);
                  const rec = data.attendance.find(
                    (a) => a.employeeId === id && a.date === date,
                  );
                  if (rec?.timingId) setQuickTimingId(rec.timingId);
                }}
                options={
                  eligible.length
                    ? eligible.map((e) => ({ value: e.id, label: e.name }))
                    : [{ value: "", label: "No eligible staff" }]
                }
              />
              <FilterSelect
                label="Quick punch shift"
                value={quickTimingId}
                onChange={setQuickTimingId}
                options={timings.map((t) => ({ value: t.id, label: t.label }))}
              />
              <Button
                type="button"
                variant={checkedIn ? "outline" : "default"}
                disabled={
                  !quickEmp ||
                  date > today() ||
                  !isWorkingDay(data, date) ||
                  quickStatus === "On leave"
                }
                onClick={() => quickPunch("in")}
              >
                <LogIn size={16} />
                Check in
              </Button>
              <Button
                type="button"
                variant={checkedIn ? "default" : "outline"}
                disabled={
                  !quickEmp ||
                  date > today() ||
                  !isWorkingDay(data, date) ||
                  quickStatus === "On leave"
                }
                onClick={() => quickPunch("out")}
              >
                <LogOut size={16} />
                Check out
              </Button>
            </div>
          </div>
        )}
      </section>
      <div className="attendance-summary-strip">
        <div className="attendance-summary-counts">
          {(["Present", "Remote", "Absent", "On leave"] as const).map((s) => (
            <span key={s} className={s.toLowerCase().replace(" ", "-")}>
              <strong>{count(s)}</strong> {s}
            </span>
          ))}
          {needsMarking && (
            <span className="unmarked">
              <strong>{unmarked}</strong> Unmarked
            </span>
          )}
        </div>
        <div
          className={`attendance-sync-status ${payrollMissing ? "missing" : ""}`}
        >
          {payrollMissing ? (
            <CircleAlert size={15} />
          ) : (
            <CheckCircle2 size={15} />
          )}
          <span>
            {payrollMissing
              ? `${payrollMissing} of ${syncRequiredTotal} entries missing for ${monthLabel(syncMonth)} payroll`
              : `${monthLabel(syncMonth)} attendance is up to date`}
          </span>
          <Link className="text-link" href="/payroll">
            Run payroll <ArrowRight size={14} className="inline" />
          </Link>
        </div>
      </div>
      <Panel
        title="Daily attendance"
        description="Approved leave is added automatically. Unpaid absences reduce pay."
        action={
          <DatePicker
            label="Attendance date"
            value={date}
            onChange={setDate}
          />
        }
      >
        <div className="table-toolbar">
          <div className="filter-group">
            <SearchInput value={search} onChange={setSearch} />
          </div>
          <div className="filter-group">
            <FilterSelect
              label="Attendance department"
              value={department}
              onChange={setDepartment}
              options={["All departments", ...departmentNames(data)]}
            />
            <FilterSelect
              label="Filter shift timing"
              value={timingFilter}
              onChange={setTimingFilter}
              options={[
                { value: "all", label: "All timings" },
                ...timings.map((t) => ({ value: t.id, label: t.label })),
              ]}
            />
            <FilterSelect
              label="Employee filter"
              value={employeeFilter}
              onChange={setEmployeeFilter}
              options={[
                { value: "all", label: "All employees" },
                ...data.employees.map((e) => ({ value: e.id, label: e.name })),
              ]}
            />
            {manual && (
              <Button variant="outline" onClick={() => setBulk(true)}>
                <ListChecks size={16} />
                Bulk mark attendance
              </Button>
            )}
          </div>
        </div>
        {(date > today() || !isWorkingDay(data, date)) && (
          <p className="info-notice">
            {date > today()
              ? "Future dates are read-only."
              : holidayOn(data, date)
                ? `Holiday: ${holidayOn(data, date)!.title}. Attendance is not required.`
                : "Non-working day. Attendance is not required."}
          </p>
        )}
        <Table className="attendance-table">
          <TableHeader>
            <TableRow>
              {manual && (
                <TableHead>
                  <Checkbox
                    aria-label="Select visible employees"
                    checked={
                      filtered.length > 0 &&
                      filtered.every((e) => selected.includes(e.id))
                    }
                    onCheckedChange={(checked) =>
                      setSelected(
                        checked ? filtered.map((e) => e.id) : [],
                      )
                    }
                  />
                </TableHead>
              )}
              <TableHead>Employee</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Shift</TableHead>
              <TableHead>Check in</TableHead>
              <TableHead>Check out</TableHead>
              <TableHead>Hours</TableHead>
              {showNotes && <TableHead>Note</TableHead>}
              {showActions && (
                <TableHead className="text-right">
                  {manual ? "Mark and edit" : "Actions"}
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((e, i) => {
              const status = attendanceFor(data, e.id, date);
              const record = data.attendance.find(
                (a) => a.employeeId === e.id && a.date === date,
              );
              const worked = ["Present", "Remote"].includes(status);
              const timing = attendanceTimingFor(data, record);
              const checkIn = record?.checkIn || timing.start;
              const checkOut = record?.checkOut ?? timing.end;
              const punctuality = attendancePunctuality(
                { status, checkIn },
                timing,
              );
              const workMins = attendanceWorkMinutes(
                { status, checkIn, checkOut },
                timing,
              );
              const none = <span className="muted">—</span>;
              return (
                <TableRow key={e.id}>
                  {manual && (
                    <TableCell>
                      <Checkbox
                        aria-label={`Select ${e.name}`}
                        checked={selected.includes(e.id)}
                        onCheckedChange={(checked) =>
                          setSelected(
                            checked
                              ? [...selected, e.id]
                              : selected.filter((id) => id !== e.id),
                          )
                        }
                      />
                    </TableCell>
                  )}
                  <TableCell>
                    <Person
                      name={e.name}
                      subtitle={`${e.code ?? e.id} · ${e.department}`}
                      index={i}
                    />
                  </TableCell>
                  <TableCell>
                    <Status value={status} />
                    {record && !["On leave", "Unmarked"].includes(status) && (
                      <div className="muted source-note">
                        {record.source === "machine"
                          ? "Punch machine"
                          : "Marked by hand"}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    {worked ? timing.label : none}
                    <PunchCount data={data} employeeId={e.id} date={date} />
                  </TableCell>
                  <TableCell>
                    {worked ? (
                      <span className="attendance-time">
                        {formatTime12h(checkIn)}
                        {punctuality?.label === "Late" && (
                          <span className="punctuality-badge late">
                            Late ({punctuality.lateMinutes}m)
                          </span>
                        )}
                      </span>
                    ) : (
                      none
                    )}
                  </TableCell>
                  <TableCell>
                    {!worked ? (
                      none
                    ) : checkOut ? (
                      formatTime12h(checkOut)
                    ) : date < today() ? (
                      <span className="punctuality-badge late">Missing</span>
                    ) : (
                      <span className="muted">Not yet</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {workMins !== null ? (
                      <strong>{formatDuration(workMins)}</strong>
                    ) : (
                      none
                    )}
                  </TableCell>
                  {showNotes && (
                    <TableCell className="max-w-48 whitespace-normal">
                      {record?.note || none}
                      <CustomValues
                        scope="attendance"
                        values={record?.customValues}
                      />
                    </TableCell>
                  )}
                  {showActions && (
                    <TableCell>
                      <div className="row-actions">
                        {status === "On leave" ? (
                          <Link className="text-link" href="/attendance?tab=leave">
                            Manage leave
                          </Link>
                        ) : !manual ? (
                          <span className="muted">—</span>
                        ) : (
                          <>
                            <div
                              className="inline-status-pills"
                              role="group"
                              aria-label={`Quick mark ${e.name}`}
                            >
                              {(["Present", "Remote", "Absent"] as const).map(
                                (choice) => (
                                  <PlainButton
                                    key={choice}
                                    title={choice}
                                    disabled={!canEdit(e.id, date)}
                                    aria-label={`Mark ${e.name} ${choice}`}
                                    aria-pressed={status === choice}
                                    className={`quick-status-pill ${choice.toLowerCase()} ${
                                      status === choice ? "active" : ""
                                    }`}
                                    onClick={() =>
                                      quickMarkStatus(e.id, choice)
                                    }
                                  >
                                    {choice[0]}
                                  </PlainButton>
                                ),
                              )}
                            </div>
                            <Button
                              variant="outline"
                              size="icon"
                              title="Edit attendance"
                              disabled={!canEdit(e.id, date)}
                              aria-label={`Edit attendance for ${e.name}`}
                              onClick={() =>
                                setEdit({ employeeId: e.id, date })
                              }
                            >
                              <Pencil size={15} />
                            </Button>
                            <Button
                              variant="outline"
                              size="icon"
                              title="Clear attendance"
                              disabled={!record || date > today()}
                              aria-label={`Clear attendance for ${e.name}`}
                              onClick={() =>
                                setRemove({ employeeId: e.id, date })
                              }
                            >
                              <Trash2 size={15} />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {!filtered.length && <Empty title="No employees for this view" />}
        <div className="panel-bottom">
          <span>
            {selected.length
              ? `${selected.length} employees selected`
              : `${filtered.length} employees`}
          </span>
          <span>
            {manual && "P Present · R Remote · A Absent · "}Hours leave out a 1h
            break
          </span>
        </div>
      </Panel>
      <Modal
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title="Attendance record"
        description="Save the status and an optional note for one employee."
      >
        {edit && (
          <AttendanceForm
            initial={edit === "new" ? undefined : edit}
            close={() => setEdit(null)}
          />
        )}
      </Modal>
      <Modal
        wide
        open={bulk}
        onOpenChange={setBulk}
        title="Bulk mark attendance"
        description="Update a date range for the selected employees."
      >
        {bulk && (
          <BulkAttendance
            ids={selected.length ? selected : filtered.map((e) => e.id)}
            start={bulkEnd}
            end={bulkEnd}
            close={() => setBulk(false)}
          />
        )}
      </Modal>
      <Modal
        open={!!remove}
        onOpenChange={(v) => !v && setRemove(null)}
        title="Clear attendance?"
        description="This removes the record and note. The date will be unmarked unless approved leave applies, and a machine sync can fill it again."
      >
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (
                remove &&
                update((d) => ({
                  ...d,
                  attendance: d.attendance.filter(
                    (a) =>
                      !(
                        a.employeeId === remove.employeeId &&
                        a.date === remove.date
                      ),
                  ),
                }))
              ) {
                setRemove(null);
                toast.success("Attendance cleared.");
              }
            }}
          >
            Clear record
          </Button>
        </div>
      </Modal>
    </>
  );
}

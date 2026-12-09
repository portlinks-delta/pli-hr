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
  Clock3,
  Laptop,
  UserX,
  Umbrella,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { useHR } from "./provider";
import { CustomInputs, CustomValues } from "./custom-inputs";
import {
  customValuesError,
  customHeaders,
  customColumns,
  fieldsFor,
  type FieldValues,
} from "@/lib/hr";
import { CheckField } from "./configuration";
import {
  PageHeading,
  Panel,
  Metric,
  Person,
  SearchInput,
  FilterSelect,
  DatePicker,
  Status,
  Empty,
  Modal,
  Field,
} from "./shared";
import {
  asDate,
  attendanceFor,
  attendancePunctuality,
  attendanceTimingFor,
  attendanceWorkMinutes,
  dateRange,
  departmentNames,
  downloadCSV,
  formatDuration,
  formatTime12h,
  holidayOn,
  isEmployed,
  isWorkingDay,
  monthEnd,
  prettyDate,
  timeMinutes,
  today,
  validDate,
  validMonth,
  validTime,
  type AttendanceStatus,
} from "@/lib/hr";

function AttendanceForm({
  initial,
  close,
}: {
  initial?: { employeeId: string; date: string };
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
    record?.status === "On leave" ? "Present" : (record?.status ?? "Present"),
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
    { status, checkIn, checkOut: selectedTiming.end },
    selectedTiming,
  );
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
      setCheckOut(selectedTiming.end);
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
    const fixedCheckOut = selectedTiming.end;
    if (status !== "Absent") {
      if (!validTime(checkIn))
        return setError("Enter a valid punch-in time.");
      if (timeMinutes(checkIn) >= timeMinutes(fixedCheckOut))
        return setError(
          "Punch-in time must be before the shift check-out time.",
        );
    }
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
                ? { timingId, checkIn, checkOut: fixedCheckOut }
                : {}),
              note: note.trim(),
              customValues,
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
            <Field label="Check-out time (shift end)">
              <Input
                aria-label="Check-out time"
                type="time"
                readOnly
                value={selectedTiming.end}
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
      <Field label="Note (optional)">
        <textarea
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
  const [customValues, setCustomValues] = useState<FieldValues>({});
  const [applied, setApplied] = useState<string[]>([]);
  function handleTimingChange(nextId: string) {
    setTimingId(nextId);
    const next = timings.find((t) => t.id === nextId);
    if (next) {
      setCheckIn(next.start);
      setCheckOut(next.end);
    }
  }
  function mergedValues(
    d: typeof data,
    t: { employeeId: string; date: string },
  ) {
    const previous =
      d.attendance.find(
        (a) => a.employeeId === t.employeeId && a.date === t.date,
      )?.customValues ?? {};
    return {
      ...previous,
      ...Object.fromEntries(
        applied.map((id) => [
          id,
          customValues[id] ??
            (fieldsFor(d, "attendance").find((f) => f.id === id)?.type ===
            "checkbox"
              ? false
              : ""),
        ]),
      ),
    };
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
    const bulkTiming = timings.find((t) => t.id === timingId) ?? defaultTiming;
    if (status !== "Absent") {
      if (!validTime(checkIn))
        return setError("Enter a valid punch-in time.");
      if (timeMinutes(checkIn) >= timeMinutes(bulkTiming.end))
        return setError(
          "Punch-in time must be before the shift check-out time.",
        );
    }
    for (const t of targets) {
      const message = customValuesError(
        data,
        "attendance",
        mergedValues(data, t),
        data.attendance.find(
          (a) => a.employeeId === t.employeeId && a.date === t.date,
        )?.customValues ?? {},
      );
      if (message)
        return setError(
          `${data.employees.find((e) => e.id === t.employeeId)?.name}: ${message}`,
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
              const values = mergedValues(d, t);
              const message = customValuesError(
                d,
                "attendance",
                values,
                old?.customValues ?? {},
              );
              if (message) throw new Error(message);
              return {
                ...t,
                status,
                ...(status !== "Absent"
                  ? { timingId, checkIn, checkOut: bulkTiming.end }
                  : {}),
                note: old?.note ?? "",
                customValues: values,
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
      <CustomInputs
        scope="attendance"
        values={customValues}
        onChange={setCustomValues}
        bulk
        applied={applied}
        onApply={setApplied}
      />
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
  const [mode, setMode] = useState<"daily" | "monthly">("daily");
  const [month, setMonth] = useState(today().slice(0, 7));
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("All departments");
  const [timingFilter, setTimingFilter] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [edit, setEdit] = useState<
    { employeeId: string; date: string } | "new" | null
  >(null);
  const [remove, setRemove] = useState<{
    employeeId: string;
    date: string;
  } | null>(null);
  const [bulk, setBulk] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (validDate(params.get("date"))) setDate(params.get("date")!);
    if (validMonth(params.get("month") ?? "")) {
      setMonth(params.get("month")!);
      setMode("monthly");
    }
    if (params.get("employee")) setEmployeeFilter(params.get("employee")!);
  }, []);
  const days = validMonth(month)
    ? dateRange(`${month}-01`, monthEnd(month))
    : [];
  const eligible = data.employees.filter((e) =>
    mode === "daily"
      ? isEmployed(e, date)
      : days.some((day) => isEmployed(e, day)),
  );
  const filtered = eligible.filter((e) => {
    if (
      !`${e.name} ${e.code}`.toLowerCase().includes(search.toLowerCase()) ||
      (department !== "All departments" && e.department !== department) ||
      (employeeFilter !== "all" && e.id !== employeeFilter)
    )
      return false;
    if (mode === "daily" && timingFilter !== "all") {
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
  const bulkStart = mode === "daily" ? date : `${month}-01`;
  const candidateEnd =
    mode === "daily" ? date : validMonth(month) ? monthEnd(month) : today();
  const bulkEnd = candidateEnd > today() ? today() : candidateEnd;
  const canEdit = (id: string, day: string) =>
    day <= today() &&
    isWorkingDay(data, day) &&
    attendanceFor(data, id, day) !== "On leave";
  function exportData() {
    const exportDays =
      mode === "daily" ? [date] : days.filter((day) => isWorkingDay(data, day));
    downloadCSV(`attendance-${mode === "daily" ? date : month}.csv`, [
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
      ...filtered.flatMap((e) =>
        exportDays
          .filter((day) => isEmployed(e, day))
          .map((day) => {
            const st = attendanceFor(data, e.id, day);
            const rec = data.attendance.find(
              (a) => a.employeeId === e.id && a.date === day,
            );
            const hasTiming = ["Present", "Remote"].includes(st);
            const timing = hasTiming
              ? attendanceTimingFor(data, rec)
              : undefined;
            const checkIn = hasTiming
              ? rec?.checkIn || timing!.start
              : "";
            const checkOut = hasTiming ? timing!.end : "";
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
              day,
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
      ),
    ]);
  }
  return (
    <>
      <PageHeading
        title="Attendance"
        description="Record daily attendance or fill missing entries for a month."
      >
        <Link className="outline-link" href="/configuration?section=attendance">
          <Settings2 size={16} />
          Attendance settings
        </Link>
        <Button variant="outline" onClick={exportData}>
          <Download size={16} />
          {mode === "daily" ? "Export day" : "Export month"}
        </Button>
        <Button onClick={() => setEdit("new")}>
          <Plus size={16} />
          Add record
        </Button>
      </PageHeading>
      {mode === "daily" && (
        <div className="metrics-grid">
          <Metric
            label="In the office"
            value={count("Present")}
            detail="Employees marked present"
            icon={<Clock3 size={19} />}
            tone="green"
          />
          <Metric
            label="Working remotely"
            value={count("Remote")}
            detail="Employees marked remote"
            icon={<Laptop size={19} />}
            tone="blue"
          />
          <Metric
            label="Absent"
            value={count("Absent")}
            detail="Employees marked absent"
            icon={<UserX size={19} />}
            tone="peach"
          />
          <Metric
            label="On leave"
            value={count("On leave")}
            detail="Approved paid or unpaid leave"
            icon={<Umbrella size={19} />}
          />
        </div>
      )}
      <Panel
        title={mode === "daily" ? "Daily attendance" : "Monthly attendance"}
        description="Approved leave is synced automatically. Missing working days must be filled before payroll is finalized."
        action={
          mode === "daily" ? (
            <DatePicker
              label="Attendance date"
              value={date}
              onChange={setDate}
            />
          ) : (
            <Input
              className="config-number"
              type="month"
              aria-label="Attendance month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          )
        }
      >
        <div className="table-toolbar">
          <div className="view-switch">
            <Button
              variant={mode === "daily" ? "secondary" : "ghost"}
              onClick={() => setMode("daily")}
            >
              Daily
            </Button>
            <Button
              variant={mode === "monthly" ? "secondary" : "ghost"}
              onClick={() => setMode("monthly")}
            >
              Monthly
            </Button>
          </div>
          <Button variant="outline" onClick={() => setBulk(true)}>
            <ListChecks size={16} />
            Bulk mark attendance
          </Button>
        </div>
        <div className="table-toolbar">
          <SearchInput value={search} onChange={setSearch} />
          <div className="filter-group">
            <FilterSelect
              label="Attendance department"
              value={department}
              onChange={setDepartment}
              options={["All departments", ...departmentNames(data)]}
            />
            {mode === "daily" && (
              <FilterSelect
                label="Filter shift timing"
                value={timingFilter}
                onChange={setTimingFilter}
                options={[
                  { value: "all", label: "All timings" },
                  ...timings.map((t) => ({ value: t.id, label: t.label })),
                ]}
              />
            )}
            <FilterSelect
              label="Employee filter"
              value={employeeFilter}
              onChange={setEmployeeFilter}
              options={[
                { value: "all", label: "All employees" },
                ...data.employees.map((e) => ({ value: e.id, label: e.name })),
              ]}
            />
          </div>
        </div>
        {mode === "daily" && (date > today() || !isWorkingDay(data, date)) && (
          <p className="info-notice">
            {date > today()
              ? "Future dates are read-only."
              : holidayOn(data, date)
                ? `Holiday: ${holidayOn(data, date)!.title}. Attendance is not required.`
                : "Non-working day. Attendance is not required."}
          </p>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <input
                  type="checkbox"
                  aria-label="Select visible employees"
                  checked={
                    filtered.length > 0 &&
                    filtered.every((e) => selected.includes(e.id))
                  }
                  onChange={(e) =>
                    setSelected(
                      e.target.checked ? filtered.map((e) => e.id) : [],
                    )
                  }
                />
              </TableHead>
              <TableHead>Employee</TableHead>
              {mode === "daily" ? (
                <>
                  <TableHead>Department</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Timing</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </>
              ) : (
                days.map((day) => (
                  <TableHead key={day} className="attendance-day-head">
                    <span>{asDate(day).getDate()}</span>
                    <small>{prettyDate(day, { weekday: "short" })}</small>
                  </TableHead>
                ))
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((e, i) => {
              const status = attendanceFor(data, e.id, date);
              const record = data.attendance.find(
                (a) => a.employeeId === e.id && a.date === date,
              );
              return (
                <TableRow key={e.id}>
                  <TableCell>
                    <input
                      type="checkbox"
                      aria-label={`Select ${e.name}`}
                      checked={selected.includes(e.id)}
                      onChange={(event) =>
                        setSelected(
                          event.target.checked
                            ? [...selected, e.id]
                            : selected.filter((id) => id !== e.id),
                        )
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Person name={e.name} subtitle={e.code ?? e.id} index={i} />
                  </TableCell>
                  {mode === "daily" ? (
                    <>
                      <TableCell>{e.department}</TableCell>
                      <TableCell>
                        <Status value={status} />
                      </TableCell>
                      <TableCell>
                        {["Present", "Remote"].includes(status) ? (
                          (() => {
                            const timing = attendanceTimingFor(data, record);
                            const inTime = record?.checkIn || timing.start;
                            const outTime = timing.end;
                            const punctuality = attendancePunctuality(
                              { status, checkIn: inTime },
                              timing,
                            );
                            const workMins = attendanceWorkMinutes(
                              { status, checkIn: inTime, checkOut: outTime },
                              timing,
                            );
                            return (
                              <div className="attendance-timing-cell">
                                <span className="attendance-timing-label">
                                  {timing.label}
                                </span>
                                <div className="attendance-timing-meta">
                                  <span>
                                    In {formatTime12h(inTime)} · Out{" "}
                                    {formatTime12h(outTime)}
                                  </span>
                                  {workMins !== null && (
                                    <span>
                                      · 1h break · {formatDuration(workMins)}{" "}
                                      work
                                    </span>
                                  )}
                                  {punctuality && (
                                    <span
                                      className={`punctuality-badge ${
                                        punctuality.label === "Late"
                                          ? "late"
                                          : "on-time"
                                      }`}
                                    >
                                      {punctuality.label === "Late"
                                        ? `Late (${punctuality.lateMinutes}m)`
                                        : "On time"}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })()
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-48 whitespace-normal">
                        {record?.note || "—"}
                        <CustomValues
                          scope="attendance"
                          values={record?.customValues}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="row-actions">
                          {status === "On leave" ? (
                            <Link className="text-link" href="/leave">
                              Manage leave
                            </Link>
                          ) : (
                            <>
                              <Button
                                variant="outline"
                                size="icon"
                                disabled={!canEdit(e.id, date)}
                                aria-label={`Edit attendance for ${e.name}`}
                                onClick={() =>
                                  setEdit({ employeeId: e.id, date })
                                }
                              >
                                <Pencil size={15} />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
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
                    </>
                  ) : (
                    days.map((day) => {
                      const employed = isEmployed(e, day);
                      const working = isWorkingDay(data, day);
                      const value = attendanceFor(data, e.id, day);
                      const rec = data.attendance.find(
                        (a) => a.employeeId === e.id && a.date === day,
                      );
                      const dayTiming = ["Present", "Remote"].includes(value)
                        ? attendanceTimingFor(data, rec)
                        : undefined;
                      const dayIn = dayTiming ? rec?.checkIn || dayTiming.start : "";
                      const dayOut = dayTiming ? dayTiming.end : "";
                      const dayWorkMins = dayTiming
                        ? attendanceWorkMinutes(
                            { status: value, checkIn: dayIn, checkOut: dayOut },
                            dayTiming,
                          )
                        : null;
                      const cellTitle =
                        holidayOn(data, day)?.title ??
                        (dayTiming
                          ? `${value} · ${dayTiming.label} (In ${formatTime12h(dayIn)} – Out ${formatTime12h(dayOut)}, 1h break${dayWorkMins !== null ? `, ${formatDuration(dayWorkMins)} work` : ""})`
                          : value);
                      const code = !employed
                        ? "—"
                        : !working
                          ? "Off"
                          : value === "On leave"
                            ? "L"
                            : value === "Unmarked"
                              ? "—"
                              : value[0];
                      return (
                        <TableCell key={day} className="attendance-day">
                          <button
                            className={`attendance-cell ${value === "Unmarked" && working && employed ? "missing" : ""} ${!working ? "off" : ""}`}
                            disabled={!employed || !canEdit(e.id, day)}
                            aria-label={`${e.name}, ${prettyDate(day)}, ${working ? value : "non-working day"}`}
                            title={cellTitle}
                            onClick={() =>
                              setEdit({ employeeId: e.id, date: day })
                            }
                          >
                            {code}
                          </button>
                        </TableCell>
                      );
                    })
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {!filtered.length && <Empty title="No employees for this view" />}
        <div className="panel-bottom">
          <span>
            {mode === "monthly"
              ? "P: Present · R: Remote · A: Absent · L: Leave · —: Missing · Off: Non-working day"
              : `${selected.length} employees selected`}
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
            start={bulkStart}
            end={bulkEnd}
            close={() => setBulk(false)}
          />
        )}
      </Modal>
      <Modal
        open={!!remove}
        onOpenChange={(v) => !v && setRemove(null)}
        title="Clear attendance?"
        description="This removes the manual record and note. The date will be unmarked unless approved leave applies."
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

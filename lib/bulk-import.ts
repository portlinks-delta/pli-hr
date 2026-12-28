import { approverBlock } from "./approvals.ts";
import {
  attendanceFor,
  EMPLOYMENT_TYPES,
  employeeError,
  fieldsFor,
  isEmployed,
  isWorkingDay,
  listName,
  netPay,
  setupId,
  timeMinutes,
  today,
  validDate,
  validTime,
  type AttendanceStatus,
  type AttendanceTiming,
  type Employee,
  type FieldScope,
  type FieldValues,
  type HRData,
  type SetupKind,
} from "./domain.ts";

export type ImportAction = "add" | "update" | "skip" | "error";
export type ImportResult = {
  line: number;
  label: string;
  action: ImportAction;
  message: string;
};
export type ImportOutcome = { data: HRData; results: ImportResult[] };
export type ImportTable = { headers: string[]; rows: string[][]; lines: number[] };

/** Parses CSV text (RFC 4180 quotes, comma/semicolon/tab separators, BOM). */
export function parseCSV(text: string): ImportTable {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const count = (ch: string) => firstLine.split(ch).length - 1;
  const sep = [",", ";", "\t"].sort((a, b) => count(b) - count(a))[0];
  const records: { cells: string[]; line: number }[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else {
        if (ch === "\n") line++;
        cell += ch;
      }
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) {
      cells.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      cells.push(cell);
      records.push({ cells, line: start });
      cells = [];
      cell = "";
      line++;
      start = line;
    } else cell += ch;
  }
  if (cell !== "" || cells.length) {
    cells.push(cell);
    records.push({ cells, line: start });
  }
  return importTable(records);
}

/** Splits records into a header and data rows, ignoring blank lines. */
export function importTable(
  records: { cells: string[]; line: number }[],
): ImportTable {
  // Undo the formula-guard apostrophe that older CSV exports added.
  const clean = (v: string) => v.trim().replace(/^'(?=[=+@\-])/, "");
  const nonEmpty = records.filter((r) => r.cells.some((c) => c.trim()));
  const [head, ...body] = nonEmpty;
  return {
    headers: (head?.cells ?? []).map(clean),
    rows: body.map((r) => r.cells.map(clean)),
    lines: body.map((r) => r.line),
  };
}

const key = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(extra\)|\binr\b|\(₹\)|₹/g, "")
    .replace(/[^a-z0-9]/g, "");

/** Returns a reader that finds a cell by any of the given header aliases. */
function columns(table: ImportTable) {
  const index = new Map<string, number>();
  table.headers.forEach((h, i) => {
    if (!index.has(key(h))) index.set(key(h), i);
  });
  const find = (aliases: string[]) =>
    aliases.map((a) => index.get(key(a))).find((i) => i !== undefined);
  return {
    has: (aliases: string[]) => find(aliases) !== undefined,
    get: (row: string[], aliases: string[]) => {
      const i = find(aliases);
      return i === undefined ? "" : (row[i] ?? "").trim();
    },
  };
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
/** Accepts YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY and 21-Dec-2026. */
export function parseImportDate(value: string): string | null {
  const v = value.trim().split(/[ T]/)[0];
  let y: number, m: number, d: number;
  let match = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) [y, m, d] = [+match[1], +match[2], +match[3]];
  else if ((match = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/)))
    [d, m, y] = [+match[1], +match[2], +match[3]];
  else if ((match = v.match(/^(\d{1,2})[-/ ]([a-z]{3})[a-z]*[-/ ,]+(\d{4})$/i))) {
    d = +match[1];
    m = MONTHS.indexOf(match[2].toLowerCase()) + 1;
    y = +match[3];
  } else return null;
  const out = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return validDate(out) ? out : null;
}

/** Accepts 09:05, 9:05:33, 9:05 AM and 21:05. Returns HH:MM. */
export function parseImportTime(value: string): string | null {
  const match = value
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?$/i);
  if (!match) return null;
  let h = +match[1];
  const m = +match[2];
  const suffix = match[3]?.toLowerCase().replace(/\./g, "");
  if (suffix) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (suffix === "pm" ? 12 : 0);
  }
  const out = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  return validTime(out) ? out : null;
}

function parseAmount(value: string): number | null {
  const n = Number(value.replace(/[₹,\s]/g, ""));
  return value.trim() && Number.isFinite(n) && n >= 0 && n <= 1e10 ? n : null;
}

/** Reads extra (custom) field columns by their label. */
function customFromRow(
  data: HRData,
  scope: FieldScope,
  cols: ReturnType<typeof columns>,
  row: string[],
  base: FieldValues,
): FieldValues | string {
  const values = { ...base };
  for (const field of fieldsFor(data, scope)) {
    if (!cols.has([field.label])) continue;
    const raw = cols.get(row, [field.label]);
    if (!raw) continue;
    if (field.type === "number") {
      const n = Number(raw.replace(/,/g, ""));
      if (!Number.isFinite(n)) return `${field.label} must be a number.`;
      values[field.id] = n;
    } else if (field.type === "date") {
      const d = parseImportDate(raw);
      if (!d) return `${field.label} must be a valid date.`;
      values[field.id] = d;
    } else if (field.type === "checkbox")
      values[field.id] = /^(yes|y|true|1)$/i.test(raw);
    else if (field.type === "dropdown") {
      const option = data.dropdownLists
        .find((l) => l.id === field.listId)
        ?.options.find((o) => o.label.toLowerCase() === raw.toLowerCase());
      if (!option) return `${field.label}: "${raw}" is not an option.`;
      values[field.id] = option.id;
    } else values[field.id] = raw;
  }
  return values;
}

const missingColumns = (
  cols: ReturnType<typeof columns>,
  required: [string, string[]][],
): ImportResult[] =>
  required
    .filter(([, aliases]) => !cols.has(aliases))
    .map(([name]) => ({
      line: 1,
      label: "Header row",
      action: "error",
      message: `Missing required column "${name}".`,
    }));

/* ---------------------------------- Employees ---------------------------------- */

const EMP = {
  code: ["Employee number", "Employee ID", "Employee code", "Emp code", "Code"],
  name: ["Name", "Employee name", "Full name"],
  email: ["Email", "Work email", "Email ID"],
  phone: ["Phone", "Mobile", "Phone number", "Mobile number"],
  department: ["Department", "Dept"],
  role: ["Job title", "Role", "Designation"],
  location: ["Location", "Office", "Branch"],
  joined: ["Joining date", "Joined", "Date of joining", "DOJ"],
  lastDay: ["Last working date", "Last day", "Exit date"],
  salary: ["Basic salary", "Basic", "Monthly basic", "Salary"],
  status: ["Status"],
  type: ["Employment type", "Employee type"],
};

export function employeeTemplate(data: HRData): (string | number)[][] {
  const items = data.config.payroll.items.filter((i) => i.active);
  const sample = data.employees.find((e) => e.status === "Active");
  return [
    [
      "Employee number",
      "Name",
      "Email",
      "Phone",
      "Department",
      "Job title",
      "Location",
      "Joining date",
      "Last working date",
      "Basic salary",
      "Status",
      "Employment type",
      ...items.map((i) => `${i.name}${i.method === "percent" ? " %" : ""}`),
      ...fieldsFor(data, "employee").map((f) => f.label),
    ],
    [
      "EMP-900",
      "Sample Person",
      "sample.person@example.com",
      "9876543210",
      sample?.department ?? "Engineering",
      sample?.role ?? "Engineer",
      sample?.location ?? "Mumbai",
      today(),
      "",
      50000,
      "Active",
      "Full-time",
      ...items.map((i) => (i.fromCtc ? "" : i.value)),
      ...fieldsFor(data, "employee").map(() => ""),
    ],
  ];
}

/**
 * Adds or updates employees, matched by employee number.
 * Blank cells keep the existing value when updating.
 * Unknown departments, job titles and locations are created.
 */
export function importEmployees(
  data: HRData,
  table: ImportTable,
  mode: "add-update" | "add-only",
): ImportOutcome {
  const cols = columns(table);
  const headerErrors = missingColumns(cols, [
    ["Employee number", EMP.code],
    ["Name", EMP.name],
    ["Email", EMP.email],
  ]);
  if (headerErrors.length) return { data, results: headerErrors };
  let next: HRData = data;
  const items = data.config.payroll.items.filter((i) => i.active);
  const seen = new Set<string>();
  const results: ImportResult[] = [];

  const listId = (kind: SetupKind, name: string, current?: string) => {
    if (!name) return current ?? next.lists[kind].find((i) => i.active)?.id ?? "";
    const found = next.lists[kind].find(
      (i) => i.name.toLowerCase() === name.toLowerCase(),
    );
    if (found) return found.id;
    const id = setupId(kind, name);
    next = {
      ...next,
      lists: { ...next.lists, [kind]: [...next.lists[kind], { id, name, active: true }] },
    };
    return id;
  };

  table.rows.forEach((row, i) => {
    const line = table.lines[i];
    const code = cols.get(row, EMP.code);
    const name = cols.get(row, EMP.name);
    const fail = (message: string) =>
      results.push({ line, label: code || name || "—", action: "error", message });
    if (!code) return fail("Employee number is required.");
    if (seen.has(code.toLowerCase()))
      return fail("This employee number appears more than once in the file.");
    seen.add(code.toLowerCase());
    const existing = next.employees.find(
      (e) => (e.code ?? "").toLowerCase() === code.toLowerCase(),
    );
    if (existing && mode === "add-only")
      return results.push({
        line,
        label: `${code} · ${existing.name}`,
        action: "skip",
        message: "Already exists. Skipped.",
      });

    const joinedRaw = cols.get(row, EMP.joined);
    const joined = joinedRaw ? parseImportDate(joinedRaw) : (existing?.joined ?? today());
    if (!joined) return fail(`Joining date "${joinedRaw}" is not a valid date.`);
    const lastRaw = cols.get(row, EMP.lastDay);
    const lastDay = lastRaw ? parseImportDate(lastRaw) : (existing?.lastDay ?? "");
    if (lastDay === null) return fail(`Last working date "${lastRaw}" is not a valid date.`);
    const salaryRaw = cols.get(row, EMP.salary);
    const salary = salaryRaw ? parseAmount(salaryRaw) : (existing?.salary ?? null);
    if (salary === null)
      return fail(salaryRaw ? `Basic salary "${salaryRaw}" is not a valid amount.` : "Basic salary is required for new employees.");
    const statusRaw = cols.get(row, EMP.status);
    const status = statusRaw
      ? (["Active", "Archived"].find((s) => s.toLowerCase() === statusRaw.toLowerCase()) as
          | Employee["status"]
          | undefined)
      : (existing?.status ?? "Active");
    if (!status) return fail(`Status must be Active or Archived, not "${statusRaw}".`);

    if (existing?.status === "Active" && status === "Archived") {
      const block = approverBlock(next, existing.id);
      if (block) return fail(block);
    }
    const typeRaw = cols.get(row, EMP.type).toLowerCase().replace(/[\s-]/g, "");
    const employmentType = typeRaw
      ? EMPLOYMENT_TYPES.find((t) => t.toLowerCase().replace("-", "") === typeRaw)
      : existing?.employmentType;
    if (typeRaw && !employmentType)
      return fail("Employment type must be Full-time or Part-time.");

    const componentValues: Record<string, number> = existing
      ? { ...existing.componentValues }
      : Object.fromEntries(
          items.filter((c) => !c.fromCtc).map((c) => [c.id, c.value]),
        );
    for (const item of items) {
      const aliases = [item.name, `${item.name} %`, `${item.name} percent`];
      const raw = cols.get(row, aliases);
      if (!raw) continue;
      const n = parseAmount(raw.replace(/%$/, ""));
      if (n === null) return fail(`${item.name} "${raw}" is not a valid amount.`);
      componentValues[item.id] = n;
    }
    const custom = customFromRow(next, "employee", cols, row, existing?.customValues ?? {});
    if (typeof custom === "string") return fail(custom);

    const listsBefore = next.lists;
    const departmentId = listId("departments", cols.get(row, EMP.department), existing?.departmentId);
    const roleId = listId("roles", cols.get(row, EMP.role), existing?.roleId);
    const locationId = listId("locations", cols.get(row, EMP.location), existing?.locationId);
    const employee: Employee = {
      ...(existing ?? {
        id: crypto.randomUUID(),
        allowance: 0,
        deduction: 0,
      }),
      code,
      name: name || existing?.name || "",
      email: (cols.get(row, EMP.email) || existing?.email || "").toLowerCase(),
      phone: cols.get(row, EMP.phone) || existing?.phone || "",
      departmentId,
      roleId,
      locationId,
      department: listName(next, "departments", departmentId),
      role: listName(next, "roles", roleId),
      location: listName(next, "locations", locationId),
      joined,
      lastDay,
      salary,
      status,
      componentValues,
      customValues: custom,
      ...(employmentType && { employmentType }),
    };
    const message = employeeError(next, employee);
    if (message) {
      next = { ...next, lists: listsBefore };
      return fail(message);
    }
    next = {
      ...next,
      employees: existing
        ? next.employees.map((e) => (e.id === existing.id ? employee : e))
        : [...next.employees, employee],
    };
    results.push({
      line,
      label: `${code} · ${employee.name}`,
      action: existing ? "update" : "add",
      message: existing ? "Details updated." : "New employee.",
    });
  });
  return { data: next, results };
}

/* ---------------------------------- Attendance --------------------------------- */

const ATT = {
  code: ["Employee number", "Employee ID", "Employee code", "Emp code", "Code", "User ID", "Enroll no", "Enrollment no", "AC-No", "Badge no"],
  date: ["Date", "Attendance date", "Punch date", "Work date"],
  datetime: ["Date time", "Datetime", "Punch date time", "Punch time stamp", "Timestamp", "Log time"],
  punch: ["Punch time", "Time", "Punch"],
  checkIn: ["Punch-in", "Punch in", "Check in", "Check-in", "In time", "In", "First in", "Clock in"],
  checkOut: ["Check-out", "Check out", "Punch out", "Punch-out", "Out time", "Out", "Last out", "Clock out"],
  status: ["Status", "Attendance status"],
  shift: ["Shift timing", "Shift"],
  note: ["Note", "Remarks", "Remark"],
};

export function attendanceTemplate(data: HRData): string[][] {
  const sample = data.employees.find((e) => e.status === "Active");
  return [
    ["Employee number", "Date", "Punch-in", "Check-out", "Status", "Note", ...fieldsFor(data, "attendance").map((f) => f.label)],
    [sample?.code ?? "EMP-001", today(), "09:02", "18:10", "Present", "", ...fieldsFor(data, "attendance").map(() => "")],
  ];
}

/**
 * Imports attendance from a daily sheet (one row per employee per day) or a raw
 * biometric punch log (one row per punch). Rows for the same employee and day are
 * merged: the earliest time is the punch-in, the latest is the check-out.
 */
export function importAttendance(
  data: HRData,
  table: ImportTable,
  mode: "missing-only" | "overwrite",
): ImportOutcome {
  const cols = columns(table);
  const hasDate = cols.has(ATT.date) || cols.has(ATT.datetime);
  const headerErrors = missingColumns(cols, [["Employee number", ATT.code]]);
  if (!hasDate)
    headerErrors.push({ line: 1, label: "Header row", action: "error", message: 'Missing required column "Date".' });
  if (headerErrors.length) return { data, results: headerErrors };

  const timings = data.config.attendance.timings;
  const results: ImportResult[] = [];
  type Day = {
    line: number;
    employee: Employee;
    date: string;
    times: string[];
    checkIn?: string;
    checkOut?: string;
    status?: AttendanceStatus;
    shift?: AttendanceTiming;
    note: string;
    custom: FieldValues;
  };
  const days = new Map<string, Day>();

  table.rows.forEach((row, i) => {
    const line = table.lines[i];
    const code = cols.get(row, ATT.code);
    const fail = (message: string) =>
      results.push({ line, label: code || "—", action: "error", message });
    if (!code) return fail("Employee number is required.");
    const employee = data.employees.find(
      (e) =>
        (e.code ?? "").toLowerCase() === code.toLowerCase() ||
        // Biometric devices often drop prefixes and zeros: EMP-007 → 7.
        (/^\d+$/.test(code) && Number((e.code ?? "").replace(/\D/g, "")) === Number(code)),
    );
    if (!employee) return fail(`No employee with number "${code}".`);

    const stamp = cols.get(row, ATT.datetime);
    const dateRaw = cols.get(row, ATT.date) || stamp;
    const date = parseImportDate(dateRaw);
    if (!date) return fail(`Date "${dateRaw}" is not a valid date.`);
    const time = (raw: string, label: string) => {
      if (!raw) return undefined;
      const t = parseImportTime(raw);
      if (!t) throw new Error(`${label} "${raw}" is not a valid time.`);
      return t;
    };
    let checkIn, checkOut, punch, stampTime;
    try {
      checkIn = time(cols.get(row, ATT.checkIn), "Punch-in");
      checkOut = time(cols.get(row, ATT.checkOut), "Check-out");
      punch = time(cols.get(row, ATT.punch), "Punch time");
      stampTime = stamp ? time(stamp.trim().split(/[ T]+/).slice(1).join(" "), "Punch time") : undefined;
    } catch (error) {
      return fail((error as Error).message);
    }
    const statusRaw = cols.get(row, ATT.status);
    let status: AttendanceStatus | undefined;
    if (statusRaw) {
      const s = statusRaw.toLowerCase();
      status = s === "p" || s === "present" ? "Present"
        : s === "a" || s === "absent" ? "Absent"
        : s === "remote" || s === "wfh" ? "Remote"
        : undefined;
      if (!status) return fail(`Status must be Present, Remote or Absent, not "${statusRaw}".`);
    }
    const shiftRaw = cols.get(row, ATT.shift);
    const shift = shiftRaw
      ? timings.find((t) => t.label.toLowerCase() === shiftRaw.toLowerCase() || t.id === shiftRaw)
      : undefined;
    if (shiftRaw && !shift) return fail(`Shift "${shiftRaw}" does not match a configured shift.`);

    const k = `${employee.id}:${date}`;
    const old = data.attendance.find((a) => a.employeeId === employee.id && a.date === date);
    const day: Day = days.get(k) ?? {
      line,
      employee,
      date,
      times: [],
      note: "",
      custom: old?.customValues ?? {},
    };
    day.times.push(...[checkIn, checkOut, punch, stampTime].filter((t): t is string => !!t));
    if (checkIn) day.checkIn = day.checkIn && day.checkIn < checkIn ? day.checkIn : checkIn;
    if (checkOut) day.checkOut = day.checkOut && day.checkOut > checkOut ? day.checkOut : checkOut;
    day.status = status ?? day.status;
    day.shift = shift ?? day.shift;
    day.note = cols.get(row, ATT.note) || day.note;
    const custom = customFromRow(data, "attendance", cols, row, day.custom);
    if (typeof custom === "string") return fail(custom);
    day.custom = custom;
    days.set(k, day);
  });

  const records = [];
  for (const day of days.values()) {
    const { employee, date, line } = day;
    const label = `${employee.code ?? employee.id} · ${employee.name} · ${date}`;
    const fail = (message: string, action: ImportAction = "error") =>
      results.push({ line, label, action, message });
    if (date > today()) { fail("Future attendance cannot be imported."); continue; }
    if (!isEmployed(employee, date)) { fail("Date is outside this employee's employment."); continue; }
    if (!isWorkingDay(data, date)) { fail("Holiday or non-working day. Skipped.", "skip"); continue; }
    const current = attendanceFor(data, employee.id, date);
    if (current === "On leave") { fail("Approved leave on this day. Skipped.", "skip"); continue; }
    if (current !== "Unmarked" && mode === "missing-only") { fail("Already marked. Skipped.", "skip"); continue; }

    const sorted = [...day.times].sort();
    const checkIn = day.checkIn ?? sorted[0];
    let checkOut = day.checkOut ?? (sorted.length > 1 ? sorted[sorted.length - 1] : undefined);
    const status: AttendanceStatus = day.status ?? (checkIn ? "Present" : "Absent");
    if (status !== "Absent" && !checkIn) { fail("Punch-in time is required for Present or Remote."); continue; }
    // Pick the stated shift, or the one whose start is closest to the punch-in.
    const shift =
      day.shift ??
      (checkIn
        ? [...timings].sort(
            (a, b) =>
              Math.abs(timeMinutes(a.start) - timeMinutes(checkIn)) -
              Math.abs(timeMinutes(b.start) - timeMinutes(checkIn)),
          )[0]
        : undefined) ??
      timings[0];
    if (status !== "Absent") {
      checkOut ??= shift.end;
      if (timeMinutes(checkIn!) >= timeMinutes(checkOut)) {
        fail(`Punch-in ${checkIn} must be before check-out ${checkOut}.`);
        continue;
      }
    }
    records.push({
      employeeId: employee.id,
      date,
      status,
      ...(status !== "Absent" ? { timingId: shift.id, checkIn, checkOut } : {}),
      note: day.note,
      customValues: day.custom,
    });
    results.push({
      line,
      label,
      action: current === "Unmarked" ? "add" : "update",
      message:
        status === "Absent"
          ? "Absent."
          : `${status} · ${checkIn}–${checkOut}${day.times.length > 2 ? ` (${day.times.length} punches)` : ""}`,
    });
  }
  const keys = new Set(records.map((r) => `${r.employeeId}:${r.date}`));
  results.sort((a, b) => a.line - b.line);
  return {
    data: {
      ...data,
      attendance: [...data.attendance.filter((a) => !keys.has(`${a.employeeId}:${a.date}`)), ...records],
    },
    results,
  };
}

/* ----------------------------------- Payroll ----------------------------------- */

const PAY = {
  code: ["Employee number", "Employee ID", "Employee code", "Emp code", "Code"],
  bonus: ["Bonus", "Bonus INR", "Incentive"],
  overtime: ["Overtime hours", "OT hours", "Overtime"],
};

export function payrollTemplate(data: HRData, month: string): (string | number)[][] {
  const run = data.payrolls.find((p) => p.month === month);
  const itemNames = [...new Set(run?.rows.flatMap((r) => r.items?.map((i) => i.name) ?? []) ?? [])];
  const overtime = data.config.payroll.overtimeEnabled;
  return [
    ["Employee number", "Name", "Bonus", ...(overtime ? ["Overtime hours"] : []), ...itemNames, ...fieldsFor(data, "payroll").map((f) => f.label)],
    ...(run?.rows ?? []).map((r) => [
      r.employeeCode ?? data.employees.find((e) => e.id === r.employeeId)?.code ?? r.employeeId,
      r.name,
      r.bonus,
      ...(overtime ? [r.overtimeHours ?? 0] : []),
      ...itemNames.map((n) => r.items?.find((i) => i.name === n)?.amount ?? ""),
      ...fieldsFor(data, "payroll").map(() => ""),
    ]),
  ];
}

/** Updates bonus, overtime hours and salary item amounts on a draft run. Blank cells keep the current value. */
export function importPayrollAdjustments(
  data: HRData,
  table: ImportTable,
  month: string,
): ImportOutcome {
  const cols = columns(table);
  const headerErrors = missingColumns(cols, [["Employee number", PAY.code]]);
  if (headerErrors.length) return { data, results: headerErrors };
  const run = data.payrolls.find((p) => p.month === month);
  if (!run || run.status !== "Draft")
    return {
      data,
      results: [{ line: 1, label: month, action: "error", message: "Create or reopen a draft payroll for this month first." }],
    };
  const results: ImportResult[] = [];
  let rows = run.rows;
  const seen = new Set<string>();
  table.rows.forEach((cells, i) => {
    const line = table.lines[i];
    const code = cols.get(cells, PAY.code);
    const fail = (message: string) =>
      results.push({ line, label: code || "—", action: "error", message });
    if (!code) return fail("Employee number is required.");
    const employee = data.employees.find((e) => (e.code ?? "").toLowerCase() === code.toLowerCase());
    const current = rows.find(
      (r) => r.employeeId === employee?.id || (r.employeeCode ?? "").toLowerCase() === code.toLowerCase(),
    );
    if (!current) return fail(`Employee "${code}" is not in this payroll run.`);
    if (seen.has(current.employeeId)) return fail("This employee appears more than once in the file.");
    seen.add(current.employeeId);
    const row = structuredClone(current);
    const amount = (aliases: string[], label: string) => {
      const raw = cols.get(cells, aliases);
      if (!raw) return undefined;
      const n = parseAmount(raw);
      if (n === null) throw new Error(`${label} "${raw}" is not a valid number.`);
      return n;
    };
    try {
      row.bonus = Math.round(amount(PAY.bonus, "Bonus") ?? row.bonus);
      const hours = amount(PAY.overtime, "Overtime hours");
      if (hours !== undefined) {
        if (!data.config.payroll.overtimeEnabled) throw new Error("Overtime is turned off in payroll settings.");
        if (hours > 744) throw new Error("Overtime cannot exceed 744 hours in a month.");
        row.overtimeHours = hours;
      }
      row.items = row.items?.map((item) => {
        const n = amount([item.name, `${item.name} INR`], item.name);
        return n === undefined ? item : { ...item, amount: Math.round(n) };
      });
    } catch (error) {
      return fail((error as Error).message);
    }
    const custom = customFromRow(data, "payroll", cols, cells, row.customValues ?? {});
    if (typeof custom === "string") return fail(custom);
    row.customValues = custom;
    row.allowance = row.items?.filter((i) => i.kind === "earning").reduce((s, i) => s + i.amount, 0) ?? row.allowance;
    row.deduction = row.items?.filter((i) => i.kind === "deduction").reduce((s, i) => s + i.amount, 0) ?? row.deduction;
    row.overtimePay = Math.round((row.overtimeHours ?? 0) * (row.overtimeRate ?? 0));
    if (netPay(row) < 0) return fail("Deductions would exceed total earnings.");
    rows = rows.map((r) => (r.employeeId === row.employeeId ? row : r));
    results.push({
      line,
      label: `${code} · ${row.name}`,
      action: "update",
      message: `Bonus ${row.bonus}${row.overtimeHours ? ` · OT ${row.overtimeHours}h` : ""} · Net ${netPay(row)}`,
    });
  });
  return {
    data: { ...data, payrolls: data.payrolls.map((p) => (p.id === run.id ? { ...p, rows } : p)) },
    results,
  };
}

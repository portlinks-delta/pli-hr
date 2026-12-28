import type { CompanyKyc, CompanyProfile } from "./company.ts";
import type { EmployeeDocument } from "./documents.ts";
import type { AttendanceRequest } from "./requests.ts";
import type { SalaryStructure } from "./salary.ts";
import type { AttendanceMode, MachinePunch, PunchMachine } from "./machines.ts";
import {
  removeFromApprovals,
  type ApprovalRequest,
  type Workflows,
} from "./approvals.ts";
import {
  loanDeductions,
  loanOverpaid,
  loanPayItems,
  type Loan,
} from "./loans.ts";

export type SetupKind = "departments" | "roles" | "locations";
export type SetupItem = { id: string; name: string; active: boolean };
export type FieldScope = "employee" | "attendance" | "payroll";
export type FieldValues = Record<string, string | number | boolean>;
export type DropdownOption = { id: string; label: string; active: boolean };
export type DropdownList = {
  id: string;
  name: string;
  options: DropdownOption[];
};
export type CustomField = {
  id: string;
  label: string;
  type: "text" | "number" | "date" | "dropdown" | "checkbox";
  required: boolean;
  scope: FieldScope;
  listId?: string;
};
export type Taxable = "Yes" | "No" | "Partially";
export type SalaryItem = {
  id: string;
  name: string;
  kind: "earning" | "deduction";
  method: "fixed" | "percent";
  value: number;
  active: boolean;
  /** A label for HR. No tax is calculated. */
  taxable?: Taxable;
  /** Created by the CTC structure, so it is not given to employees by default. */
  fromCtc?: boolean;
};
export type LeaveType = {
  id: string;
  name: string;
  paid: boolean;
  active: boolean;
};
export type AttendanceTiming = {
  id: string;
  label: string;
  start: string;
  end: string;
};
export const PLI_ATTENDANCE_TIMINGS: AttendanceTiming[] = [
  { id: "shift-8-5", label: "8:00 AM – 5:00 PM", start: "08:00", end: "17:00" },
  { id: "shift-9-6", label: "9:00 AM – 6:00 PM", start: "09:00", end: "18:00" },
  { id: "shift-10-7", label: "10:00 AM – 7:00 PM", start: "10:00", end: "19:00" },
];
export type Configuration = {
  attendance: {
    workdays: number[];
    annualLeaveDays: number;
    leaveTypes: LeaveType[];
    timings: AttendanceTiming[];
    defaultTimingId?: string;
    sixDayWeekApplied?: boolean;
    /** Missing means the punch machine. */
    mode?: AttendanceMode;
  };
  payroll: {
    payday: number;
    overtimeEnabled: boolean;
    overtimeRate: number;
    items: SalaryItem[];
  };
  /** Outside `payroll`, which decides whether a draft payroll is up to date. */
  salaryStructure?: SalaryStructure;
  workflows?: Workflows;
};
export const EMPLOYMENT_TYPES = ["Full-time", "Part-time"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export type Employee = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  location: string;
  joined: string;
  salary: number;
  allowance: number;
  deduction: number;
  status: "Active" | "Archived";
  code?: string;
  phone?: string;
  lastDay?: string;
  departmentId?: string;
  roleId?: string;
  locationId?: string;
  customValues?: Record<string, string | number | boolean>;
  componentValues?: Record<string, number>;
  /** Missing means full-time. */
  employmentType?: EmploymentType;
  /** Annual, in INR. */
  ctc?: number;
};
/** An unfinished new employee. Kept apart so payroll and attendance never see it. */
export type EmployeeDraft = { id: string; savedOn: string; employee: Employee };
export type AttendanceStatus = "Present" | "Remote" | "Absent" | "On leave";
export type Attendance = {
  employeeId: string;
  date: string;
  status: AttendanceStatus;
  timingId?: string;
  checkIn?: string;
  /** Blank while the employee is still checked in. */
  checkOut?: string;
  note?: string;
  customValues?: FieldValues;
  /** Missing means marked by hand, which a machine sync never changes. */
  source?: "machine";
};
export type Leave = {
  id: string;
  employeeId: string;
  type: string;
  typeId?: string;
  start: string;
  end: string;
  reason: string;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled";
};
export type PayItem = {
  componentId: string;
  name: string;
  kind: "earning" | "deduction";
  method: "fixed" | "percent";
  rate: number;
  amount: number;
};
export type PayRow = {
  employeeId: string;
  name: string;
  department: string;
  salary: number;
  allowance: number;
  bonus: number;
  deduction: number;
  employeeCode?: string;
  monthlySalary?: number;
  scheduledDays?: number;
  eligibleDays?: number;
  paidDays?: number;
  unpaidDays?: number;
  missingDates?: string[];
  items?: PayItem[];
  overtimeHours?: number;
  overtimeRate?: number;
  overtimePay?: number;
  customValues?: FieldValues;
  customSnapshot?: { label: string; value: string }[];
};
export type Payroll = {
  id: string;
  month: string;
  status: "Draft" | "Finalized";
  rows: PayRow[];
  company: string;
  finalizedAt?: string;
  sourceKey?: string;
  payDate?: string;
  reopened?: boolean;
};
export type CompanyEvent = {
  id: string;
  title: string;
  date: string;
  category: "Company" | "Holiday";
  description: string;
};
export type Settings = {
  company: string;
  email: string;
  location: string;
  allowance: number;
  deduction: number;
  /** Address, logo, tax numbers and registrations. Absent until first saved. */
  profile?: CompanyProfile;
  /** Created the first time company details are saved. */
  orgId?: string;
  kyc?: CompanyKyc;
};
export type HRData = {
  version: 3;
  employees: Employee[];
  attendance: Attendance[];
  leaves: Leave[];
  payrolls: Payroll[];
  events: CompanyEvent[];
  settings: Settings;
  config: Configuration;
  lists: Record<SetupKind, SetupItem[]>;
  customFields: CustomField[];
  dropdownLists: DropdownList[];
  documents?: EmployeeDocument[];
  loans?: Loan[];
  attendanceRequests?: AttendanceRequest[];
  employeeDrafts?: EmployeeDraft[];
  approvals?: ApprovalRequest[];
  machines?: PunchMachine[];
  machinePunches?: MachinePunch[];
};
export const departments = [
  "Engineering",
  "Design",
  "Marketing",
  "People",
  "Finance",
];
export const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
export const compactMoney = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
export function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function today() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function asDate(s: string) {
  return new Date(`${s}T12:00:00`);
}
export function validDate(s: unknown): s is string {
  return (
    typeof s === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    !Number.isNaN(asDate(s).getTime()) &&
    dateKey(asDate(s)) === s
  );
}
export function prettyDate(s: string, options?: Intl.DateTimeFormatOptions) {
  return asDate(s).toLocaleDateString(
    "en-IN",
    options ?? { day: "numeric", month: "short", year: "numeric" },
  );
}
export function monthLabel(s: string) {
  return prettyDate(`${s}-01`, { month: "long", year: "numeric" });
}
export function validMonth(s: string) {
  return (
    /^\d{4}-(0[1-9]|1[0-2])$/.test(s) &&
    Number(s.slice(0, 4)) >= 1900 &&
    Number(s.slice(0, 4)) <= 9998
  );
}
export function lastMonth() {
  const d = asDate(today());
  return dateKey(new Date(d.getFullYear(), d.getMonth() - 1, 1)).slice(0, 7);
}
export function monthEnd(month: string) {
  return dateKey(
    new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0),
  );
}
export function daysBetween(start: string, end: string) {
  return (
    Math.round(
      (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) /
        86400000,
    ) + 1
  );
}
export function dateRange(start: string, end: string): string[] {
  if (
    !validDate(start) ||
    !validDate(end) ||
    end < start ||
    daysBetween(start, end) > 370
  )
    return [];
  return Array.from({ length: daysBetween(start, end) }, (_, i) => {
    const d = asDate(start);
    d.setDate(d.getDate() + i);
    return dateKey(d);
  });
}
export function validTime(s: unknown): s is string {
  return typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}
export function timeMinutes(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
export function formatTime12h(hhmm: string) {
  if (!validTime(hhmm)) return hhmm;
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}
export const PLI_BREAK_MINUTES = 60;
export function attendanceTimingFor(
  data: HRData,
  record?: Pick<Attendance, "timingId" | "checkIn">,
): AttendanceTiming {
  const timings = data.config.attendance.timings?.length
    ? data.config.attendance.timings
    : PLI_ATTENDANCE_TIMINGS;
  return (
    timings.find((t) => t.id === record?.timingId) ??
    (record?.checkIn
      ? timings.find((t) => t.start === record.checkIn)
      : undefined) ??
    timings[0]
  );
}
export function attendancePunctuality(
  record?: { status: AttendanceStatus | "Unmarked"; checkIn?: string },
  timing?: AttendanceTiming,
): { label: "On time" | "Late"; lateMinutes: number } | null {
  if (
    !record ||
    !["Present", "Remote"].includes(record.status) ||
    !validTime(record.checkIn) ||
    !timing ||
    !validTime(timing.start)
  )
    return null;
  const lateMinutes = timeMinutes(record.checkIn) - timeMinutes(timing.start);
  return lateMinutes > 0
    ? { label: "Late", lateMinutes }
    : { label: "On time", lateMinutes: 0 };
}
export function attendanceWorkMinutes(
  record?: {
    status: AttendanceStatus | "Unmarked";
    checkIn?: string;
    checkOut?: string;
  },
  timing?: AttendanceTiming,
): number | null {
  if (!record || !["Present", "Remote"].includes(record.status) || !timing)
    return null;
  if (record.checkOut === "") return null;
  const checkIn = validTime(record.checkIn) ? record.checkIn : timing.start;
  const checkOut = validTime(record.checkOut) ? record.checkOut : timing.end;
  if (!validTime(checkIn) || !validTime(checkOut)) return null;
  const span = timeMinutes(checkOut) - timeMinutes(checkIn);
  return Math.max(0, span - PLI_BREAK_MINUTES);
}
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
export function defaultConfig(): Configuration {
  return {
    attendance: {
      workdays: [1, 2, 3, 4, 5, 6],
      annualLeaveDays: 24,
      leaveTypes: [
        { id: "leave-annual", name: "Annual", paid: true, active: true },
        { id: "leave-sick", name: "Sick", paid: true, active: true },
        { id: "leave-personal", name: "Personal", paid: true, active: true },
        { id: "leave-unpaid", name: "Unpaid", paid: false, active: true },
      ],
      timings: structuredClone(PLI_ATTENDANCE_TIMINGS),
      sixDayWeekApplied: true,
    },
    payroll: {
      payday: 31,
      overtimeEnabled: false,
      overtimeRate: 0,
      items: [
        {
          id: "pay-allowance",
          name: "Allowance",
          kind: "earning",
          method: "fixed",
          value: 8000,
          active: true,
        },
        {
          id: "pay-deduction",
          name: "Deduction",
          kind: "deduction",
          method: "fixed",
          value: 2500,
          active: true,
        },
      ],
    },
  };
}
export function setupId(kind: string, name: string) {
  return `${kind}-${Array.from(name.toLowerCase())
    .map((c) => c.codePointAt(0)!.toString(16))
    .join("")}`;
}
export function setupItems(kind: SetupKind, names: string[]): SetupItem[] {
  return [...new Set(names)].map((name) => ({
    id: setupId(kind, name),
    name,
    active: true,
  }));
}
export function departmentNames(data: HRData) {
  return data.lists.departments.map((d) => d.name);
}
export function listName(data: HRData, kind: SetupKind, id?: string) {
  return data.lists[kind].find((item) => item.id === id)?.name ?? "";
}
export function normalizeNames(data: HRData): HRData {
  return {
    ...data,
    employees: data.employees.map((e) => {
      const items = data.config.payroll.items.filter(
        (c) => c.active && Object.hasOwn(e.componentValues ?? {}, c.id),
      );
      const total = (kind: SalaryItem["kind"]) =>
        items
          .filter((c) => c.kind === kind)
          .reduce(
            (sum, c) =>
              sum +
              (c.method === "percent"
                ? (e.salary * e.componentValues![c.id]) / 100
                : e.componentValues![c.id]),
            0,
          );
      return {
        ...e,
        allowance: Math.round(total("earning")),
        deduction: Math.round(total("deduction")),
        department:
          listName(data, "departments", e.departmentId) || e.department,
        role: listName(data, "roles", e.roleId) || e.role,
        location: listName(data, "locations", e.locationId) || e.location,
      };
    }),
    leaves: data.leaves.map((l) => ({
      ...l,
      type:
        data.config.attendance.leaveTypes.find((t) => t.id === l.typeId)
          ?.name ?? l.type,
    })),
  };
}
export function isEmployed(e: Employee, day: string) {
  return (
    e.joined <= day && (e.lastDay ? day <= e.lastDay : e.status === "Active")
  );
}
export function holidayOn(data: HRData, day: string) {
  return data.events.find((e) => e.category === "Holiday" && e.date === day);
}
export function isWorkingDay(data: HRData, day: string) {
  return (
    data.config.attendance.workdays.includes(asDate(day).getDay()) &&
    !holidayOn(data, day)
  );
}
export function workingDates(data: HRData, month: string) {
  return validMonth(month)
    ? dateRange(`${month}-01`, monthEnd(month)).filter((day) =>
        isWorkingDay(data, day),
      )
    : [];
}
export function leaveType(data: HRData, leave: Leave) {
  return data.config.attendance.leaveTypes.find(
    (t) => t.id === leave.typeId || (!leave.typeId && t.name === leave.type),
  );
}
export function usedLeave(data: HRData, employeeId: string, year: string) {
  return data.leaves
    .filter(
      (l) =>
        l.employeeId === employeeId &&
        l.status === "Approved" &&
        leaveType(data, l)?.paid !== false,
    )
    .reduce((sum, l) => {
      const start = l.start < `${year}-01-01` ? `${year}-01-01` : l.start;
      const end = l.end > `${year}-12-31` ? `${year}-12-31` : l.end;
      return sum + Math.max(0, daysBetween(start, end));
    }, 0);
}
export function reservedLeave(
  data: HRData,
  employeeId: string,
  year: string,
  exceptId?: string,
) {
  return data.leaves
    .filter(
      (l) =>
        l.id !== exceptId &&
        l.employeeId === employeeId &&
        ["Pending", "Approved"].includes(l.status) &&
        leaveType(data, l)?.paid !== false &&
        l.start.startsWith(year),
    )
    .reduce((s, l) => s + daysBetween(l.start, l.end), 0);
}
export function validateLeave(data: HRData, request: Leave, approving = false) {
  const employee = data.employees.find((e) => e.id === request.employeeId);
  if (!employee || employee.status !== "Active")
    return "Choose an active employee.";
  if (
    !validDate(request.start) ||
    !validDate(request.end) ||
    request.end < request.start
  )
    return "Choose a valid date range.";
  if (request.start.slice(0, 4) !== request.end.slice(0, 4))
    return "Keep the request within one calendar year.";
  if (
    request.start < employee.joined ||
    (employee.lastDay && request.end > employee.lastDay)
  )
    return "Leave dates must fall within the employee’s employment dates.";
  const type = leaveType(data, request);
  if (!type || !type.active) return "Choose an active leave type.";
  if (
    data.leaves.some(
      (l) =>
        l.id !== request.id &&
        l.employeeId === request.employeeId &&
        ["Pending", "Approved"].includes(l.status) &&
        l.start <= request.end &&
        l.end >= request.start,
    )
  )
    return "This employee already has leave for these dates.";
  if (type.paid) {
    const reserved = data.leaves
      .filter(
        (l) =>
          l.id !== request.id &&
          l.employeeId === request.employeeId &&
          (approving
            ? l.status === "Approved"
            : ["Pending", "Approved"].includes(l.status)) &&
          leaveType(data, l)?.paid !== false &&
          l.start.slice(0, 4) === request.start.slice(0, 4),
      )
      .reduce((s, l) => s + daysBetween(l.start, l.end), 0);
    if (
      reserved + daysBetween(request.start, request.end) >
      data.config.attendance.annualLeaveDays
    )
      return `This request exceeds the ${data.config.attendance.annualLeaveDays}-day annual allowance.`;
  }
  return "";
}
export function attendanceFor(
  data: HRData,
  employeeId: string,
  date: string,
): AttendanceStatus | "Unmarked" {
  if (
    data.leaves.some(
      (l) =>
        l.employeeId === employeeId &&
        l.status === "Approved" &&
        l.start <= date &&
        l.end >= date,
    )
  )
    return "On leave";
  return (
    data.attendance.find((a) => a.employeeId === employeeId && a.date === date)
      ?.status ?? "Unmarked"
  );
}
export function netPay(r: PayRow) {
  return Math.round(
    r.salary + r.allowance + r.bonus + (r.overtimePay ?? 0) - r.deduction,
  );
}
export function payrollTotal(p: Payroll) {
  return p.rows.reduce((s, r) => s + netPay(r), 0);
}
export function payday(data: HRData, month: string) {
  let day = asDate(
    `${month}-${String(Math.min(data.config.payroll.payday, Number(monthEnd(month).slice(-2)))).padStart(2, "0")}`,
  );
  for (let i = 0; i < 370; i++) {
    if (isWorkingDay(data, dateKey(day))) return dateKey(day);
    day.setDate(day.getDate() - 1);
  }
  return monthEnd(month);
}
/** A short fingerprint for noticing that something changed. */
export function hashText(source: string) {
  let a = 2166136261,
    b = 5381;
  for (let i = 0; i < source.length; i++) {
    a = Math.imul(a ^ source.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ source.charCodeAt(i);
  }
  return `${source.length}-${a >>> 0}-${b >>> 0}`;
}
/** Salary items that can affect pay, without the labels that cannot. */
function payingItems(data: HRData) {
  return data.config.payroll.items
    .filter(
      (i) =>
        !i.fromCtc ||
        data.employees.some((e) => Object.hasOwn(e.componentValues ?? {}, i.id)),
    )
    .map(({ taxable: _taxable, fromCtc: _fromCtc, ...item }) => item);
}
export function payrollSourceKey(data: HRData, month: string) {
  // Exclude unrelated months and payroll edits when detecting stale drafts.
  const loans = loanDeductions(data, month);
  const source = JSON.stringify({
    month,
    config: {
      workdays: data.config.attendance.workdays,
      annualLeaveDays: data.config.attendance.annualLeaveDays,
      leaveTypes: data.config.attendance.leaveTypes,
      payroll: { ...data.config.payroll, items: payingItems(data) },
    },
    company: data.settings.company,
    employees: data.employees.filter(
      (e) =>
        e.joined <= monthEnd(month) &&
        (!e.lastDay || e.lastDay >= `${month}-01`),
    ),
    holidays: data.events
      .filter((e) => e.category === "Holiday")
      .map((e) => e.date)
      .sort(),
    attendance: data.attendance
      .filter((a) => a.date.startsWith(month))
      // Who recorded a day does not affect pay.
      .map(({ source: _source, ...a }) => a)
      .sort((a, b) =>
        `${a.employeeId}${a.date}`.localeCompare(`${b.employeeId}${b.date}`),
      ),
    leaves: data.leaves.filter(
      (l) =>
        l.status === "Approved" &&
        l.start <= monthEnd(month) &&
        l.end >= `${month}-01`,
    ),
    // Only present when a loan is due, so drafts saved without loans stay current.
    ...(loans.length && { loans }),
  });
  return hashText(source);
}
export function makePayroll(data: HRData, month: string): Payroll {
  const days = workingDates(data, month);
  const loans = loanDeductions(data, month);
  const rows = data.employees
    .filter((e) => days.some((day) => isEmployed(e, day)))
    .map((e) => {
      const eligible = days.filter((day) => isEmployed(e, day));
      const missingDates = eligible.filter(
        (day) => attendanceFor(data, e.id, day) === "Unmarked",
      );
      const paid = eligible.filter((day) => {
        const status = attendanceFor(data, e.id, day);
        if (["Present", "Remote"].includes(status)) return true;
        if (status === "On leave") {
          const l = data.leaves.find(
            (l) =>
              l.employeeId === e.id &&
              l.status === "Approved" &&
              l.start <= day &&
              l.end >= day,
          );
          return !!l && leaveType(data, l)?.paid !== false;
        }
        return false;
      }).length;
      const ratio = days.length ? paid / days.length : 0;
      const salary = Math.round(e.salary * ratio);
      const items: PayItem[] = data.config.payroll.items
        .filter((c) => c.active && Object.hasOwn(e.componentValues ?? {}, c.id))
        .map((c) => {
          const rate = e.componentValues![c.id];
          const amount =
            c.kind === "earning"
              ? Math.round(
                  (c.method === "percent" ? (e.salary * rate) / 100 : rate) *
                    ratio,
                )
              : Math.round(
                  c.method === "percent" ? (salary * rate) / 100 : rate,
                );
          return {
            componentId: c.id,
            name: c.name,
            kind: c.kind,
            method: c.method,
            rate,
            amount,
          };
        });
      items.push(
        ...loanPayItems(
          loans.filter((l) => l.employeeId === e.id),
          items.reduce(
            (s, i) => s + (i.kind === "earning" ? i.amount : -i.amount),
            salary,
          ),
        ),
      );
      return {
        employeeId: e.id,
        employeeCode: e.code,
        name: e.name,
        department: e.department,
        salary,
        monthlySalary: e.salary,
        scheduledDays: days.length,
        eligibleDays: eligible.length,
        paidDays: paid,
        unpaidDays: eligible.length - paid - missingDates.length,
        missingDates,
        items,
        allowance: items
          .filter((i) => i.kind === "earning")
          .reduce((s, i) => s + i.amount, 0),
        deduction: items
          .filter((i) => i.kind === "deduction")
          .reduce((s, i) => s + i.amount, 0),
        bonus: 0,
        overtimeHours: 0,
        overtimeRate: data.config.payroll.overtimeEnabled
          ? data.config.payroll.overtimeRate
          : 0,
        overtimePay: 0,
        customValues: currentCustomValues(data, 'payroll', data.payrolls.find(p => p.month === month && p.status === 'Draft')?.rows.find(r => r.employeeId === e.id)?.customValues),
      };
    });
  return {
    id: `pay-${month}`,
    month,
    status: "Draft",
    rows,
    company: data.settings.company,
    sourceKey: payrollSourceKey(data, month),
    payDate: payday(data, month),
  };
}
export function payrollIssues(data: HRData, run: Payroll): string[] {
  const issues: string[] = [];
  if (!run.rows.length) issues.push("No eligible employees in this run.");
  if (!workingDates(data, run.month).length)
    issues.push("This month has no configured working days.");
  if (run.sourceKey !== payrollSourceKey(data, run.month))
    issues.push(
      "Source data changed. Recalculate this draft before finalizing.",
    );
  const missing = run.rows.reduce(
    (s, r) => s + (r.missingDates?.length ?? 0),
    0,
  );
  if (missing)
    issues.push(
      `${missing} attendance entries are missing. Complete them in Attendance, then recalculate.`,
    );
  if (workingDates(data, run.month).some((day) => day > today()))
    issues.push(
      "This period still has future working days. Finalize after attendance is complete.",
    );
  if (
    run.rows.some(
      (r) =>
        netPay(r) < 0 ||
        [
          r.salary,
          r.allowance,
          r.bonus,
          r.deduction,
          r.overtimeHours ?? 0,
          r.overtimeRate ?? 0,
          r.overtimePay ?? 0,
          ...(r.items?.map((i) => i.amount) ?? []),
        ].some((n) => !Number.isFinite(n) || n < 0),
    )
  )
    issues.push("Correct invalid amounts or deductions that exceed earnings.");
  for (const row of run.rows) {
    const error = customValuesError(data, "payroll", row.customValues ?? {});
    if (error) issues.push(`${row.name}: ${error}`);
    const loan = loanOverpaid(data, row.employeeId, row.items ?? []);
    if (loan)
      issues.push(
        `${row.name}: the EMI for "${loan.name}" is more than the amount outstanding.`,
      );
  }
  return issues;
}
export function employeeError(data: HRData, e: Employee) {
  if (!e.name.trim() || !e.roleId || !e.departmentId || !e.locationId)
    return "Name, department, job title, and location are required.";
  if (!e.code?.trim()) return "Employee number is required.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.email))
    return "Enter a valid work email.";
  if (
    data.employees.some(
      (other) =>
        other.id !== e.id &&
        (other.email.toLowerCase() === e.email.trim().toLowerCase() ||
          other.code?.toLowerCase() === e.code?.trim().toLowerCase()),
    )
  )
    return "Employee number and email must be unique.";
  if (
    !validDate(e.joined) ||
    (e.lastDay && (!validDate(e.lastDay) || e.lastDay < e.joined))
  )
    return "Enter valid employment dates. Last working date cannot be before joining.";
  if (
    [
      e.salary,
      e.allowance,
      e.deduction,
      ...Object.values(e.componentValues ?? {}),
    ].some((n) => !Number.isFinite(n) || n < 0 || n > 1e10)
  )
    return "Salary amounts must be nonnegative numbers.";
  return customValuesError(
    data,
    "employee",
    e.customValues ?? {},
    data.employees.find((other) => other.id === e.id)?.customValues ?? {},
  );
}
export function deleteEmployee(source: HRData, id: string): HRData {
  const data = removeFromApprovals(source, id);
  return {
    ...data,
    employees: data.employees.filter((e) => e.id !== id),
    attendance: data.attendance.filter((a) => a.employeeId !== id),
    leaves: data.leaves.filter((l) => l.employeeId !== id),
    ...(data.documents && {
      documents: data.documents.filter((d) => d.employeeId !== id),
    }),
    ...(data.loans && {
      loans: data.loans.filter((l) => l.employeeId !== id),
    }),
    ...(data.attendanceRequests && {
      attendanceRequests: data.attendanceRequests.filter(
        (r) => r.employeeId !== id,
      ),
    }),
    ...(data.machinePunches && {
      machinePunches: data.machinePunches.filter((p) => p.employeeId !== id),
    }),
    payrolls: data.payrolls.map((p) =>
      p.status === "Draft"
        ? { ...p, rows: p.rows.filter((r) => r.employeeId !== id) }
        : p,
    ),
  };
}

export function fieldsFor(data: HRData, scope: FieldScope) {
  return data.customFields.filter((f) => f.scope === scope);
}
export function fieldValueLabel(
  data: HRData,
  field: CustomField,
  value: unknown,
) {
  if (value === undefined || value === "") return "";
  if (field.type === "dropdown")
    return (
      data.dropdownLists
        .find((l) => l.id === field.listId)
        ?.options.find((o) => o.id === value)?.label ?? String(value)
    );
  if (field.type === "checkbox") return value ? "Yes" : "No";
  return String(value);
}
export function customValuesError(
  data: HRData,
  scope: FieldScope,
  values: FieldValues,
  previous: FieldValues = values,
  required = true,
): string {
  for (const [id, value] of Object.entries(values)) {
    const field = data.customFields.find(
      (f) => f.id === id && f.scope === scope,
    );
    if (!field) return "This record contains an unknown extra field.";
    if (value === "") continue;
    if (
      field.type === "number" &&
      (typeof value !== "number" || !Number.isFinite(value))
    )
      return `${field.label} must be a number.`;
    if (field.type === "text" && typeof value !== "string")
      return `${field.label} must be text.`;
    if (field.type === "date" && !validDate(value))
      return `${field.label} must be a valid date.`;
    if (field.type === "checkbox" && typeof value !== "boolean")
      return `${field.label} must be checked or unchecked.`;
    if (field.type === "dropdown") {
      const option = data.dropdownLists
        .find((l) => l.id === field.listId)
        ?.options.find((o) => o.id === value);
      if (!option || (!option.active && previous[id] !== value))
        return `Choose an active ${field.label} option.`;
    }
  }
  if (required)
    for (const field of fieldsFor(data, scope)) {
      const value = values[field.id];
      if (
        field.required &&
        (value === undefined ||
          value === "" ||
          (field.type === "checkbox" && value !== true))
      )
        return `${field.label} is required.`;
    }
  return "";
}
export function currentCustomValues(data: HRData, scope: FieldScope, values: FieldValues = {}): FieldValues {
  return Object.fromEntries(Object.entries(values).filter(([id, value]) => !customValuesError(data, scope, { [id]: value }, { [id]: value }, false)));
}
export function customSnapshot(
  data: HRData,
  scope: FieldScope,
  values: FieldValues = {},
) {
  return fieldsFor(data, scope)
    .filter((f) => values[f.id] !== undefined && values[f.id] !== "")
    .map((f) => ({
      label: f.label,
      value: fieldValueLabel(data, f, values[f.id]),
    }));
}
export function customHeaders(data: HRData, scope: FieldScope) {
  return fieldsFor(data, scope).map((f) => `${f.label} (extra)`);
}
export function customColumns(
  data: HRData,
  scope: FieldScope,
  values: FieldValues = {},
) {
  return fieldsFor(data, scope).map((f) =>
    fieldValueLabel(data, f, values[f.id]),
  );
}
export function customFieldUsage(
  data: HRData,
  fieldId: string,
  optionId?: string,
) {
  const field = data.customFields.find((f) => f.id === fieldId);
  if (!field) return 0;
  const records =
    field.scope === "employee"
      ? data.employees
      : field.scope === "attendance"
        ? data.attendance
        : data.payrolls
            .filter((p) => p.status === "Draft")
            .flatMap((p) => p.rows);
  return records.filter((r) => {
    const value = r.customValues?.[fieldId];
    return optionId ? value === optionId : value !== undefined && value !== "";
  }).length;
}
export function dropdownOptionUsage(
  data: HRData,
  listId: string,
  optionId: string,
) {
  return data.customFields
    .filter((f) => f.listId === listId)
    .reduce((sum, f) => sum + customFieldUsage(data, f.id, optionId), 0);
}
export function deleteCustomField(data: HRData, fieldId: string): HRData {
  const remove = (values: FieldValues = {}) =>
    Object.fromEntries(Object.entries(values).filter(([id]) => id !== fieldId));
  return {
    ...data,
    customFields: data.customFields.filter((f) => f.id !== fieldId),
    employees: data.employees.map((e) => ({
      ...e,
      customValues: remove(e.customValues),
    })),
    attendance: data.attendance.map((a) => ({
      ...a,
      customValues: remove(a.customValues),
    })),
    payrolls: data.payrolls.map((p) =>
      p.status === "Draft"
        ? {
            ...p,
            rows: p.rows.map((r) => ({
              ...r,
              customValues: remove(r.customValues),
            })),
          }
        : p,
    ),
  };
}

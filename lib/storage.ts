import {
  asDate,
  dateKey,
  defaultConfig,
  departments,
  holidayOn,
  isEmployed,
  PLI_ATTENDANCE_TIMINGS,
  setupItems,
  setupId,
  normalizeNames,
  timeMinutes,
  today,
  validDate,
  validMonth,
  validTime,
  type HRData,
  type SetupKind,
  type CustomField,
  customValuesError,
  EMPLOYMENT_TYPES,
} from "./domain.ts";
import { companyProfileErrors, isCompanyProfile, kycError } from "./company.ts";
import { isEmployeeDocument } from "./documents.ts";
import { loanError } from "./loans.ts";
import { isAttendanceRequest } from "./requests.ts";
import { isMachinePunch, isPunchMachine } from "./machines.ts";
import { isApprovalRequest, isWorkflows } from "./approvals.ts";
import { isSalaryStructure, TAXABLE } from "./salary.ts";

function requireCondition(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) throw new Error(message);
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function text(value: unknown) {
  return typeof value === "string";
}
function amount(value: unknown) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1e10
  );
}
function safeId(value: unknown) {
  return (
    typeof value === "string" &&
    /^[a-zA-Z0-9_-]{1,1000}$/.test(value) &&
    !["__proto__", "constructor", "prototype"].includes(value)
  );
}
function unique(values: string[], message: string) {
  requireCondition(new Set(values).size === values.length, message);
}

export function migrateData(input: unknown): HRData {
  requireCondition(record(input), "Backup must contain a data object.");
  requireCondition(
    input.version === 1 || input.version === 2 || input.version === 3,
    "Unsupported data version.",
  );
  for (const key of ["employees", "attendance", "leaves", "payrolls", "events"])
    requireCondition(
      Array.isArray(input[key]) && input[key].every(record),
      `Invalid ${key} records.`,
    );
  requireCondition(record(input.settings), "Company settings are missing.");
  const data = structuredClone(input) as unknown as HRData;
  const legacy = input.version === 1;
  for (const e of data.employees)
    requireCondition(
      text(e.name) &&
        text(e.email) &&
        text(e.department) &&
        text(e.role) &&
        text(e.location),
      "An employee is missing name, email, or job information.",
    );
  if (legacy) {
    data.version = 3;
    data.config = defaultConfig();
    data.config.payroll.items[0].value = amount(data.settings.allowance)
      ? data.settings.allowance
      : 8000;
    data.config.payroll.items[1].value = amount(data.settings.deduction)
      ? data.settings.deduction
      : 2500;
    data.customFields = [];
    data.lists = {
      departments: setupItems("departments", [
        ...departments,
        ...data.employees.map((e) => e.department),
      ]),
      roles: setupItems("roles", [
        "Software Engineer",
        "Product Designer",
        "Marketing Specialist",
        "People Partner",
        "Financial Analyst",
        ...data.employees.map((e) => e.role),
      ]),
      locations: setupItems("locations", [
        "Bengaluru",
        "Mumbai",
        "Remote",
        ...data.employees.map((e) => e.location),
      ]),
    };
    for (const e of data.employees) {
      e.code = e.id;
      e.phone = "";
      e.departmentId = setupId("departments", e.department);
      e.roleId = setupId("roles", e.role);
      e.locationId = setupId("locations", e.location);
      e.customValues = {};
      e.componentValues = {
        "pay-allowance": e.allowance,
        "pay-deduction": e.deduction,
      };
    }
    for (const l of data.leaves) {
      requireCondition(
        text(l.type) &&
          validDate(l.start) &&
          validDate(l.end) &&
          l.end >= l.start,
        "Invalid saved leave dates or type.",
      );
      let type = data.config.attendance.leaveTypes.find(
        (t) => t.name === l.type,
      );
      if (!type) {
        type = {
          id: setupId("leave", l.type),
          name: l.type,
          paid: true,
          active: true,
        };
        data.config.attendance.leaveTypes.push(type);
      }
      l.typeId = type.id;
    }
    data.leaves = data.leaves.flatMap((l) => {
      if (l.start.slice(0, 4) === l.end.slice(0, 4)) return [l];
      requireCondition(
        Number(l.end.slice(0, 4)) - Number(l.start.slice(0, 4)) <= 1,
        "Saved leave may span at most two calendar years.",
      );
      return [
        { ...l, end: `${l.start.slice(0, 4)}-12-31` },
        { ...l, id: `${l.id}-next-year`, start: `${l.end.slice(0, 4)}-01-01` },
      ];
    });
    // Preserve historical payroll values. Old drafts must be explicitly recalculated.
    for (const run of data.payrolls) {
      run.payDate ??= run.finalizedAt;
    }
  }
  if (input.version !== 3) {
    requireCondition(
      Array.isArray(data.customFields),
      "Custom fields are missing.",
    );
    data.dropdownLists = [];
    data.customFields.forEach((field, index) => {
      requireCondition(record(field), "Invalid custom field.");
      field.scope = "employee";
      const legacyField = field as CustomField & { options?: unknown };
      if (field.type === "dropdown") {
        requireCondition(
          Array.isArray(legacyField.options) &&
            legacyField.options.every((o) => text(o) && o.trim()),
          "Invalid saved dropdown choices.",
        );
        const options = (legacyField.options as string[]).map((label, i) => ({
          id: "option-" + i,
          label,
          active: true,
        }));
        const listId = "legacy-list-" + index;
        data.dropdownLists.push({
          id: listId,
          name: field.label + " choices",
          options,
        });
        field.listId = listId;
        for (const employee of data.employees) {
          const value = employee.customValues?.[field.id];
          if (value !== undefined && value !== "") {
            const option = options.find((o) => o.label === value);
            requireCondition(
              option,
              "An employee has an unknown saved dropdown choice.",
            );
            employee.customValues![field.id] = option.id;
          }
        }
      }
      delete legacyField.options;
    });
    for (const a of data.attendance) a.customValues ??= {};
    for (const p of data.payrolls)
      for (const row of p.rows) row.customValues ??= {};
    data.version = 3;
  }
  if (data.settings.company === "Bloom Technologies")
    data.settings.company = "PLI";
  if (data.settings.email === "people@bloom.team")
    data.settings.email = "hr@pli.example";
  data.employees = data.employees.map((e) => ({
    ...e,
    email: e.email.replace("@bloom.team", "@pli.example"),
  }));
  data.payrolls = data.payrolls.map((p) => ({
    ...p,
    company: p.company === "Bloom Technologies" ? "PLI" : p.company,
  }));
  if (
    !Array.isArray(data.config.attendance.timings) ||
    !data.config.attendance.timings.length
  ) {
    data.config.attendance.timings = structuredClone(PLI_ATTENDANCE_TIMINGS);
  }
  if (!data.config.attendance.sixDayWeekApplied) {
    if (
      Array.isArray(data.config.attendance.workdays) &&
      JSON.stringify([...data.config.attendance.workdays].sort()) === "[1,2,3,4,5]"
    ) {
      data.config.attendance.workdays = [1, 2, 3, 4, 5, 6];
    }
    if (
      data.config.attendance.workdays.includes(6) &&
      data.attendance.length > 0 &&
      !data.attendance.some((a) => asDate(a.date).getDay() === 6)
    ) {
      const now = asDate(today());
      const timings = data.config.attendance.timings;
      const existing = new Set(
        data.attendance.map((a) => `${a.employeeId}:${a.date}`),
      );
      for (let back = 119; back >= 0; back--) {
        const day = new Date(now);
        day.setDate(day.getDate() - back);
        if (day.getDay() !== 6) continue;
        const dKey = dateKey(day);
        if (holidayOn(data, dKey)) continue;
        data.employees.forEach((e, i) => {
          if (!isEmployed(e, dKey) || existing.has(`${e.id}:${dKey}`)) return;
          const onLeave = data.leaves.some(
            (l) =>
              l.employeeId === e.id &&
              l.status === "Approved" &&
              l.start <= dKey &&
              l.end >= dKey,
          );
          if (onLeave) return;
          const status =
            (i + back) % 13 === 0
              ? "Absent"
              : (i + back) % 5 === 0
                ? "Remote"
                : "Present";
          const shift = timings[(i + back) % timings.length];
          const isLate = status !== "Absent" && (i + back) % 7 === 0;
          const lateMinutes = timeMinutes(shift.start) + 15;
          const lateTime = `${String(Math.floor(lateMinutes / 60)).padStart(2, "0")}:${String(lateMinutes % 60).padStart(2, "0")}`;
          data.attendance.push({
            employeeId: e.id,
            date: dKey,
            status,
            ...(status !== "Absent"
              ? {
                  timingId: shift.id,
                  checkIn:
                    isLate && lateMinutes < timeMinutes(shift.end)
                      ? lateTime
                      : shift.start,
                  checkOut: shift.end,
                }
              : {}),
          });
        });
      }
    }
    data.config.attendance.sixDayWeekApplied = true;
  }
  assertValidData(data);
  return normalizeNames(data);
}

export function assertValidData(data: HRData) {
  requireCondition(
    data.version === 3 &&
      record(data.config) &&
      record(data.config.attendance) &&
      record(data.config.payroll),
    "Attendance and payroll configuration are missing.",
  );
  requireCondition(
    record(data.settings) &&
      [
        data.settings.company,
        data.settings.email,
        data.settings.location,
      ].every(text) &&
      data.settings.company.trim(),
    "Invalid company settings.",
  );
  if (data.documents !== undefined) {
    const owners = new Set(data.employees.map((e) => e.id));
    requireCondition(
      Array.isArray(data.documents) &&
        data.documents.every(
          (d) =>
            isEmployeeDocument(d) &&
            validDate(d.uploadedOn) &&
            owners.has(d.employeeId),
        ) &&
        new Set(data.documents.map((d) => d.id)).size === data.documents.length,
      "Invalid employee documents.",
    );
  }
  if (data.loans !== undefined) {
    const owners = new Set(data.employees.map((e) => e.id));
    requireCondition(
      Array.isArray(data.loans) &&
        data.loans.every(
          (l) =>
            record(l) &&
            safeId(l.id) &&
            owners.has(l.employeeId) &&
            text(l.name) &&
            text(l.startMonth) &&
            !loanError(l) &&
            ["Pending", "Approved"].includes(l.status) &&
            validDate(l.createdOn),
        ) &&
        new Set(data.loans.map((l) => l.id)).size === data.loans.length,
      "Invalid loan records.",
    );
  }
  if (data.machines !== undefined) {
    requireCondition(
      Array.isArray(data.machines) && data.machines.every(isPunchMachine),
      "Invalid punch machine.",
    );
    unique(
      data.machines.map((m) => m.id),
      "Duplicate punch machine IDs.",
    );
  }
  if (data.machinePunches !== undefined) {
    const owners = new Set(data.employees.map((e) => e.id));
    requireCondition(
      Array.isArray(data.machinePunches) &&
        data.machinePunches.every(
          (p) => isMachinePunch(p) && owners.has(p.employeeId),
        ),
      "Invalid machine punches.",
    );
  }
  if (data.attendanceRequests !== undefined) {
    const owners = new Set(data.employees.map((e) => e.id));
    requireCondition(
      Array.isArray(data.attendanceRequests) &&
        data.attendanceRequests.every(
          (r) => isAttendanceRequest(r) && owners.has(r.employeeId),
        ) &&
        new Set(data.attendanceRequests.map((r) => r.id)).size ===
          data.attendanceRequests.length,
      "Invalid attendance requests.",
    );
  }
  if (data.settings.profile !== undefined) {
    requireCondition(
      isCompanyProfile(data.settings.profile),
      "Invalid company details.",
    );
    const [problem] = Object.values(companyProfileErrors(data.settings.profile));
    requireCondition(!problem, problem ?? "");
  }
  requireCondition(
    data.settings.orgId === undefined || /^\d{6}$/.test(data.settings.orgId),
    "Invalid organization ID.",
  );
  if (data.settings.kyc !== undefined) {
    const problem = kycError(data.settings.kyc);
    requireCondition(!problem, problem);
  }
  requireCondition(
    data.config.salaryStructure === undefined ||
      isSalaryStructure(data.config.salaryStructure),
    "Invalid CTC structure.",
  );
  requireCondition(
    data.config.workflows === undefined || isWorkflows(data.config.workflows),
    "Invalid approval workflows.",
  );
  if (data.approvals !== undefined) {
    requireCondition(
      Array.isArray(data.approvals) && data.approvals.every(isApprovalRequest),
      "Invalid approval requests.",
    );
    unique(
      data.approvals.map((r) => r.id),
      "Duplicate approval request IDs.",
    );
  }
  if (data.employeeDrafts !== undefined) {
    requireCondition(
      Array.isArray(data.employeeDrafts) &&
        data.employeeDrafts.every(
          (d) =>
            record(d) &&
            safeId(d.id) &&
            validDate(d.savedOn) &&
            record(d.employee) &&
            [d.employee.name, d.employee.email, d.employee.joined].every(text) &&
            amount(d.employee.salary),
        ),
      "Invalid employee drafts.",
    );
    unique(
      data.employeeDrafts.map((d) => d.id),
      "Duplicate employee drafts.",
    );
  }
  requireCondition(
    amount(data.settings.allowance) && amount(data.settings.deduction),
    "Invalid salary defaults.",
  );
  requireCondition(
    record(data.lists) && Array.isArray(data.customFields),
    "Setup lists or employee fields are missing.",
  );
  for (const kind of ["departments", "roles", "locations"] as SetupKind[]) {
    const items = data.lists[kind];
    requireCondition(
      Array.isArray(items) &&
        items.every(
          (i) =>
            record(i) &&
            safeId(i.id) &&
            text(i.name) &&
            i.name.trim() &&
            typeof i.active === "boolean",
        ),
      `Invalid ${kind} list.`,
    );
    unique(
      items.map((i) => i.id),
      `Duplicate ${kind} IDs.`,
    );
    unique(
      items.map((i) => i.name.trim().toLowerCase()),
      `Duplicate ${kind} names.`,
    );
  }
  const attendance = data.config.attendance;
  requireCondition(
    attendance.mode === undefined ||
      ["machine", "manual"].includes(attendance.mode),
    "Invalid attendance mode.",
  );
  requireCondition(
    Array.isArray(attendance.workdays) &&
      attendance.workdays.length > 0 &&
      attendance.workdays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    "Select at least one valid working weekday.",
  );
  unique(attendance.workdays.map(String), "Working weekdays cannot repeat.");
  requireCondition(
    Number.isInteger(attendance.annualLeaveDays) &&
      attendance.annualLeaveDays >= 0 &&
      attendance.annualLeaveDays <= 366,
    "Annual leave must be between 0 and 366 days.",
  );
  requireCondition(
    Array.isArray(attendance.leaveTypes) &&
      attendance.leaveTypes.every(
        (t) =>
          record(t) &&
          safeId(t.id) &&
          text(t.name) &&
          t.name.trim() &&
          typeof t.paid === "boolean" &&
          typeof t.active === "boolean",
      ),
    "Invalid leave types.",
  );
  unique(
    attendance.leaveTypes.map((t) => t.id),
    "Duplicate leave type IDs.",
  );
  unique(
    attendance.leaveTypes.map((t) => t.name.toLowerCase().trim()),
    "Duplicate leave type names.",
  );
  requireCondition(
    Array.isArray(attendance.timings) &&
      attendance.timings.length > 0 &&
      attendance.timings.every(
        (t) =>
          record(t) &&
          safeId(t.id) &&
          text(t.label) &&
          t.label.trim() &&
          validTime(t.start) &&
          validTime(t.end) &&
          timeMinutes(t.end) > timeMinutes(t.start),
      ),
    "Invalid attendance timings. End time must be after start time.",
  );
  unique(
    attendance.timings.map((t) => t.id),
    "Duplicate attendance timing IDs.",
  );
  const pay = data.config.payroll;
  requireCondition(
    Number.isInteger(pay.payday) && pay.payday >= 1 && pay.payday <= 31,
    "Payday must be between 1 and 31.",
  );
  requireCondition(
    typeof pay.overtimeEnabled === "boolean" &&
      amount(pay.overtimeRate) &&
      (!pay.overtimeEnabled || pay.overtimeRate > 0),
    "Enter a positive hourly rate to enable overtime.",
  );
  requireCondition(
    Array.isArray(pay.items) &&
      pay.items.every(
        (c) =>
          record(c) &&
          safeId(c.id) &&
          text(c.name) &&
          c.name.trim() &&
          ["earning", "deduction"].includes(c.kind) &&
          ["fixed", "percent"].includes(c.method) &&
          amount(c.value) &&
          (c.taxable === undefined || TAXABLE.includes(c.taxable)) &&
          typeof c.active === "boolean",
      ),
    "Invalid salary items.",
  );
  unique(
    pay.items.map((c) => c.id),
    "Duplicate salary item IDs.",
  );
  unique(
    pay.items.map((c) => c.name.toLowerCase().trim()),
    "Duplicate salary item names.",
  );
  requireCondition(
    Array.isArray(data.dropdownLists),
    "Dropdown lists are missing.",
  );
  for (const list of data.dropdownLists) {
    requireCondition(
      record(list) &&
        safeId(list.id) &&
        text(list.name) &&
        list.name.trim() &&
        Array.isArray(list.options),
      "Invalid dropdown list.",
    );
    requireCondition(
      list.options.every(
        (o) =>
          record(o) &&
          safeId(o.id) &&
          text(o.label) &&
          o.label.trim() &&
          typeof o.active === "boolean",
      ),
      "Invalid dropdown option.",
    );
    unique(
      list.options.map((o) => o.id),
      "Duplicate dropdown option IDs.",
    );
    unique(
      list.options.map((o) => o.label.trim().toLowerCase()),
      "Duplicate dropdown option labels.",
    );
  }
  unique(
    data.dropdownLists.map((l) => l.id),
    "Duplicate dropdown list IDs.",
  );
  unique(
    data.dropdownLists.map((l) => l.name.trim().toLowerCase()),
    "Duplicate dropdown list names.",
  );
  requireCondition(
    data.customFields.every(
      (f) =>
        record(f) &&
        safeId(f.id) &&
        text(f.label) &&
        f.label.trim() &&
        ["text", "number", "date", "dropdown", "checkbox"].includes(f.type) &&
        ["employee", "attendance", "payroll"].includes(f.scope) &&
        typeof f.required === "boolean" &&
        (f.type !== "dropdown" ||
          data.dropdownLists.some((l) => l.id === f.listId)),
    ),
    "Invalid custom field or dropdown reference.",
  );
  unique(
    data.customFields.map((f) => f.id),
    "Duplicate custom field IDs.",
  );
  unique(
    data.customFields.map((f) => f.scope + ":" + f.label.trim().toLowerCase()),
    "Duplicate field names in the same area.",
  );
  const ids = new Set(data.employees.map((e) => e.id));
  requireCondition(
    data.employees.every(
      (e) =>
        safeId(e.id) &&
        text(e.name) &&
        e.name.trim() &&
        text(e.email) &&
        text(e.code) &&
        e.code.trim() &&
        text(e.role) &&
        text(e.department) &&
        text(e.location) &&
        validDate(e.joined) &&
        (!e.lastDay || (validDate(e.lastDay) && e.lastDay >= e.joined)) &&
        ["Active", "Archived"].includes(e.status) &&
        (e.employmentType === undefined ||
          EMPLOYMENT_TYPES.includes(e.employmentType)) &&
        (e.ctc === undefined || amount(e.ctc)) &&
        [e.salary, e.allowance, e.deduction].every(amount),
    ),
    "Invalid employee details, dates, or salary.",
  );
  unique(
    data.employees.map((e) => e.id),
    "Duplicate employee IDs.",
  );
  unique(
    data.employees.map((e) => e.code!.toLowerCase().trim()),
    "Duplicate employee numbers.",
  );
  unique(
    data.employees.map((e) => e.email.toLowerCase().trim()),
    "Duplicate employee emails.",
  );
  for (const e of data.employees) {
    for (const [kind, id] of [
      ["departments", e.departmentId],
      ["roles", e.roleId],
      ["locations", e.locationId],
    ] as const)
      requireCondition(
        data.lists[kind].some((i) => i.id === id),
        `${e.name} references a missing ${kind} entry.`,
      );
    requireCondition(
      record(e.componentValues) &&
        Object.entries(e.componentValues).every(
          ([id, value]) =>
            safeId(id) && pay.items.some((c) => c.id === id) && amount(value),
        ),
      `Invalid salary items for ${e.name}.`,
    );
    requireCondition(
      record(e.customValues),
      `Invalid extra fields for ${e.name}.`,
    );
    requireCondition(
      !customValuesError(
        data,
        "employee",
        e.customValues!,
        e.customValues!,
        false,
      ),
      "Invalid custom field value on " + e.name,
    );
  }
  requireCondition(
    data.attendance.every(
      (a) =>
        ids.has(a.employeeId) &&
        validDate(a.date) &&
        ["Present", "Remote", "Absent", "On leave"].includes(a.status) &&
        (a.timingId === undefined || safeId(a.timingId)) &&
        (a.checkIn === undefined || a.checkIn === "" || validTime(a.checkIn)) &&
        (a.checkOut === undefined ||
          a.checkOut === "" ||
          validTime(a.checkOut)) &&
        (a.note === undefined || text(a.note)) &&
        (a.source === undefined || a.source === "machine"),
    ),
    "Invalid attendance record or employee reference.",
  );
  for (const a of data.attendance) {
    requireCondition(
      a.customValues === undefined || record(a.customValues),
      "Invalid attendance extra fields.",
    );
    requireCondition(
      !customValuesError(
        data,
        "attendance",
        a.customValues ?? {},
        a.customValues ?? {},
        false,
      ),
      "Invalid attendance extra field value.",
    );
  }
  unique(
    data.attendance.map((a) => `${a.employeeId}:${a.date}`),
    "Duplicate attendance entries for the same employee and day.",
  );
  requireCondition(
    data.leaves.every(
      (l) =>
        safeId(l.id) &&
        ids.has(l.employeeId) &&
        text(l.type) &&
        attendance.leaveTypes.some((t) => t.id === l.typeId) &&
        validDate(l.start) &&
        validDate(l.end) &&
        l.end >= l.start &&
        daysSameYear(l.start, l.end) &&
        text(l.reason) &&
        ["Pending", "Approved", "Rejected", "Cancelled"].includes(l.status),
    ),
    "Invalid leave record, date range, or employee reference.",
  );
  unique(
    data.leaves.map((l) => l.id),
    "Duplicate leave request IDs.",
  );
  requireCondition(
    data.events.every(
      (e) =>
        safeId(e.id) &&
        text(e.title) &&
        e.title.trim() &&
        validDate(e.date) &&
        ["Company", "Holiday"].includes(e.category) &&
        text(e.description),
    ),
    "Invalid calendar event.",
  );
  unique(
    data.events.map((e) => e.id),
    "Duplicate calendar event IDs.",
  );
  for (const p of data.payrolls) {
    requireCondition(
      safeId(p.id) &&
        text(p.month) &&
        validMonth(p.month) &&
        ["Draft", "Finalized"].includes(p.status) &&
        text(p.company) &&
        Array.isArray(p.rows) &&
        (!p.payDate || validDate(p.payDate)) &&
        (!p.finalizedAt || validDate(p.finalizedAt)) &&
        (!p.sourceKey || text(p.sourceKey)),
      "Invalid payroll period or details.",
    );
    requireCondition(
      p.rows.every(
        (r) =>
          record(r) &&
          safeId(r.employeeId) &&
          (p.status === "Finalized" || ids.has(r.employeeId)) &&
          text(r.name) &&
          text(r.department) &&
          [r.salary, r.allowance, r.bonus, r.deduction].every(amount),
      ),
      "Invalid payroll row or employee reference.",
    );
    unique(
      p.rows.map((r) => r.employeeId),
      "An employee is duplicated in a payroll run.",
    );
    for (const row of p.rows) {
      requireCondition(
        row.customValues === undefined || record(row.customValues),
        "Invalid payroll extra fields.",
      );
      if (p.status === "Draft")
        requireCondition(
          !customValuesError(
            data,
            "payroll",
            row.customValues ?? {},
            row.customValues ?? {},
            false,
          ),
          "Invalid payroll extra field value.",
        );
      else
        requireCondition(
          Object.entries(row.customValues ?? {}).every(
            ([id, value]) =>
              safeId(id) &&
              (typeof value === "string" ||
                typeof value === "boolean" ||
                (typeof value === "number" && Number.isFinite(value))),
          ),
          "Invalid historical payroll extra fields.",
        );
      requireCondition(
        row.customSnapshot === undefined ||
          (Array.isArray(row.customSnapshot) &&
            row.customSnapshot.every(
              (f) => record(f) && text(f.label) && text(f.value),
            )),
        "Invalid payslip field snapshot.",
      );
      for (const key of [
        "monthlySalary",
        "scheduledDays",
        "eligibleDays",
        "paidDays",
        "unpaidDays",
        "overtimeHours",
        "overtimeRate",
        "overtimePay",
      ] as const)
        requireCondition(
          row[key] === undefined || amount(row[key]),
          "Invalid payroll calculation values.",
        );
      requireCondition(
        !row.missingDates ||
          (Array.isArray(row.missingDates) &&
            row.missingDates.every(validDate)),
        "Invalid payroll attendance dates.",
      );
      requireCondition(
        !row.items ||
          (Array.isArray(row.items) &&
            row.items.every(
              (i) =>
                record(i) &&
                safeId(i.componentId) &&
                text(i.name) &&
                ["earning", "deduction"].includes(i.kind) &&
                ["fixed", "percent"].includes(i.method) &&
                amount(i.rate) &&
                amount(i.amount),
            )),
        "Invalid payroll salary items.",
      );
      if (row.items) {
        unique(
          row.items.map((i) => i.componentId),
          "Duplicate salary items in a payroll row.",
        );
        requireCondition(
          row.allowance ===
            Math.round(
              row.items
                .filter((i) => i.kind === "earning")
                .reduce((s, i) => s + i.amount, 0),
            ) &&
            row.deduction ===
              Math.round(
                row.items
                  .filter((i) => i.kind === "deduction")
                  .reduce((s, i) => s + i.amount, 0),
              ),
          "Payroll item totals do not match the saved row.",
        );
      }
      requireCondition(
        (row.overtimeHours ?? 0) <= 744,
        "Overtime cannot exceed 744 hours per month.",
      );
      if (row.overtimePay !== undefined)
        requireCondition(
          row.overtimePay ===
            Math.round((row.overtimeHours ?? 0) * (row.overtimeRate ?? 0)),
          "Overtime pay does not match hours and rate.",
        );
      if (p.status === "Finalized")
        requireCondition(
          row.salary + row.allowance + row.bonus + (row.overtimePay ?? 0) >=
            row.deduction,
          "Finalized payroll has deductions that exceed earnings.",
        );
    }
  }
  unique(
    data.payrolls.map((p) => p.id),
    "Duplicate payroll IDs.",
  );
  unique(
    data.payrolls.map((p) => p.month),
    "More than one payroll run exists for the same month.",
  );
}
function daysSameYear(start: string, end: string) {
  return start.slice(0, 4) === end.slice(0, 4);
}

export function downloadText(
  filename: string,
  content: string,
  type = "application/json",
) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

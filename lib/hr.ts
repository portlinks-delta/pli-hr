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
};
export type AttendanceStatus = "Present" | "Remote" | "Absent" | "On leave";
export type Attendance = {
  employeeId: string;
  date: string;
  status: AttendanceStatus;
};
export type Leave = {
  id: string;
  employeeId: string;
  type: "Annual" | "Sick" | "Personal";
  start: string;
  end: string;
  reason: string;
  status: "Pending" | "Approved" | "Rejected";
};
export type PayRow = {
  employeeId: string;
  name: string;
  department: string;
  salary: number;
  allowance: number;
  bonus: number;
  deduction: number;
};
export type Payroll = {
  id: string;
  month: string;
  status: "Draft" | "Finalized";
  rows: PayRow[];
  company: string;
  finalizedAt?: string;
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
};
export type HRData = {
  version: 1;
  employees: Employee[];
  attendance: Attendance[];
  leaves: Leave[];
  payrolls: Payroll[];
  events: CompanyEvent[];
  settings: Settings;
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
export function prettyDate(s: string, options?: Intl.DateTimeFormatOptions) {
  return asDate(s).toLocaleDateString(
    "en-IN",
    options ?? { day: "numeric", month: "short", year: "numeric" },
  );
}
export function monthLabel(s: string) {
  return prettyDate(`${s}-01`, { month: "long", year: "numeric" });
}
export function daysBetween(start: string, end: string) {
  return (
    Math.round(
      (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) /
        86400000,
    ) + 1
  );
}
export function netPay(r: PayRow) {
  return Math.round(r.salary + r.allowance + r.bonus - r.deduction);
}
export function payrollTotal(p: Payroll) {
  return p.rows.reduce((sum, row) => sum + netPay(row), 0);
}
export function usedLeave(data: HRData, employeeId: string, year: string) {
  return data.leaves
    .filter((l) => l.employeeId === employeeId && l.status === "Approved")
    .reduce((sum, l) => {
      const start = l.start < `${year}-01-01` ? `${year}-01-01` : l.start;
      const end = l.end > `${year}-12-31` ? `${year}-12-31` : l.end;
      return sum + Math.max(0, daysBetween(start, end));
    }, 0);
}
export function validateLeave(data: HRData, request: Leave, approving = false) {
  if (
    !data.employees.some(
      (e) => e.id === request.employeeId && e.status === "Active",
    )
  )
    return "Choose an active employee.";
  if (!request.start || !request.end || request.end < request.start)
    return "Choose a valid date range.";
  if (request.start.slice(0, 4) !== request.end.slice(0, 4))
    return "Keep the request within one calendar year.";
  if (
    data.leaves.some(
      (l) =>
        l.id !== request.id &&
        l.employeeId === request.employeeId &&
        l.status !== "Rejected" &&
        l.start <= request.end &&
        l.end >= request.start,
    )
  )
    return "This employee already has leave for these dates.";
  const reserved = data.leaves
    .filter(
      (l) =>
        l.id !== request.id &&
        l.employeeId === request.employeeId &&
        (approving ? l.status === "Approved" : l.status !== "Rejected") &&
        l.start.slice(0, 4) === request.start.slice(0, 4),
    )
    .reduce((s, l) => s + daysBetween(l.start, l.end), 0);
  if (reserved + daysBetween(request.start, request.end) > 24)
    return "This request exceeds the 24-day annual allowance.";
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
export function makePayroll(data: HRData, month: string): Payroll {
  return {
    id: `pay-${month}`,
    month,
    status: "Draft",
    company: data.settings.company,
    rows: data.employees
      .filter((e) => e.status === "Active" && e.joined <= `${month}-31`)
      .map((e) => ({
        employeeId: e.id,
        name: e.name,
        department: e.department,
        salary: e.salary,
        allowance: e.allowance,
        deduction: e.deduction,
        bonus: 0,
      })),
  };
}
export function seedData(): HRData {
  const names = [
    "Aarav Sharma",
    "Priya Mehta",
    "Rohan Kapoor",
    "Ananya Patel",
    "Vikram Singh",
    "Ishita Shah",
    "Arjun Nair",
    "Sneha Reddy",
    "Kabir Malhotra",
    "Diya Joshi",
    "Aditya Rao",
    "Meera Iyer",
    "Rahul Verma",
    "Kavya Menon",
    "Dev Gupta",
    "Nisha Desai",
    "Karan Bhatia",
    "Tara Sethi",
    "Aisha Khan",
    "Neel Kulkarni",
    "Sana Ali",
    "Aryan Bose",
    "Riya Das",
    "Dhruv Jain",
  ];
  const roles = [
    "Software Engineer",
    "Product Designer",
    "Marketing Specialist",
    "People Partner",
    "Financial Analyst",
  ];
  const now = asDate(today());
  const employees: Employee[] = names.map((name, i) => ({
    id: `EMP-${String(i + 1).padStart(3, "0")}`,
    name,
    email: `${name.toLowerCase().replaceAll(" ", ".")}@pli.example`,
    role: roles[i % 5],
    department: departments[i % 5],
    location: ["Bengaluru", "Mumbai", "Remote"][i % 3],
    joined: `${now.getFullYear() - 1}-${String((i % 9) + 1).padStart(2, "0")}-12`,
    salary: 45000 + i * 2500,
    allowance: 8000 + (i % 3) * 2000,
    deduction: 2500 + (i % 4) * 500,
    status: "Active",
  }));
  const data: HRData = {
    version: 1,
    employees,
    attendance: [],
    leaves: [],
    payrolls: [],
    events: [],
    settings: {
      company: "PLI",
      email: "hr@pli.example",
      location: "Bengaluru, India",
      allowance: 8000,
      deduction: 2500,
    },
  };
  for (let back = 89; back >= 0; back--) {
    const day = new Date(now);
    day.setDate(day.getDate() - back);
    if (day.getDay() === 0 || day.getDay() === 6) continue;
    employees.forEach((e, i) =>
      data.attendance.push({
        employeeId: e.id,
        date: dateKey(day),
        status:
          (i + back) % 13 === 0
            ? "Absent"
            : (i + back) % 5 === 0
              ? "Remote"
              : "Present",
      }),
    );
  }
  const offset = (n: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + n);
    return dateKey(d);
  };
  data.leaves = [
    {
      id: "leave-1",
      employeeId: "EMP-002",
      type: "Annual",
      start: offset(3),
      end: offset(5),
      reason: "Family vacation",
      status: "Pending",
    },
    {
      id: "leave-2",
      employeeId: "EMP-007",
      type: "Personal",
      start: offset(1),
      end: offset(1),
      reason: "Personal commitment",
      status: "Pending",
    },
    {
      id: "leave-3",
      employeeId: "EMP-004",
      type: "Sick",
      start: offset(0),
      end: offset(0),
      reason: "Taking a day to recover",
      status: "Approved",
    },
    {
      id: "leave-4",
      employeeId: "EMP-011",
      type: "Annual",
      start: offset(7),
      end: offset(9),
      reason: "Planned time off",
      status: "Pending",
    },
  ];
  for (let back = 3; back > 0; back--) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const p = makePayroll(data, dateKey(d).slice(0, 7));
    p.status = "Finalized";
    p.finalizedAt = dateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    p.rows = p.rows.map((r, i) => ({
      ...r,
      bonus: (i % 5) * (4 - back) * 350,
    }));
    data.payrolls.push(p);
  }
  data.events = [
    {
      id: "event-1",
      title: "Monthly team town hall",
      date: offset(2),
      category: "Company",
      description: "Company updates and questions.",
    },
    {
      id: "event-2",
      title: "Design & engineering sync",
      date: offset(0),
      category: "Company",
      description: "Team meeting in the main conference room.",
    },
    {
      id: "event-3",
      title: "Wellness Friday",
      date: offset(5),
      category: "Company",
      description: "Employee wellness session.",
    },
    {
      id: "event-4",
      title: "Company holiday",
      date: offset(12),
      category: "Holiday",
      description: "Office closed.",
    },
  ];
  return data;
}
export function downloadCSV(name: string, rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const s = String(v);
    return `"${(/^[=+@\-\t\r]/.test(s) ? "'" : "") + s.replaceAll('"', '""')}"`;
  };
  const url = URL.createObjectURL(
    new Blob(
      ["\uFEFF" + rows.map((r) => r.map(escape).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

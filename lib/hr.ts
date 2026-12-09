export * from "./domain.ts";
export * from "./storage.ts";
import {
  asDate,
  today,
  dateKey,
  departments,
  setupId,
  setupItems,
  defaultConfig,
  makePayroll,
  PLI_ATTENDANCE_TIMINGS,
  type Employee,
  type HRData,
} from "./domain.ts";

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
    code: `EMP-${String(i + 1).padStart(3, "0")}`,
    phone: "",
    departmentId: setupId("departments", departments[i % 5]),
    roleId: setupId("roles", roles[i % 5]),
    locationId: setupId("locations", ["Bengaluru", "Mumbai", "Remote"][i % 3]),
    customValues: {},
    componentValues: {
      "pay-allowance": 8000 + (i % 3) * 2000,
      "pay-deduction": 2500 + (i % 4) * 500,
    },
  }));
  const data: HRData = {
    version: 3,
    dropdownLists: [],
    config: defaultConfig(),
    lists: {
      departments: setupItems("departments", departments),
      roles: setupItems("roles", roles),
      locations: setupItems("locations", ["Bengaluru", "Mumbai", "Remote"]),
    },
    customFields: [],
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
  for (let back = 119; back >= 0; back--) {
    const day = new Date(now);
    day.setDate(day.getDate() - back);
    if (day.getDay() === 0) continue;
    employees.forEach((e, i) => {
      const status =
        (i + back) % 13 === 0
          ? "Absent"
          : (i + back) % 5 === 0
            ? "Remote"
            : "Present";
      const shift = PLI_ATTENDANCE_TIMINGS[(i + back) % PLI_ATTENDANCE_TIMINGS.length];
      const isLate = status !== "Absent" && (i + back) % 7 === 0;
      data.attendance.push({
        employeeId: e.id,
        date: dateKey(day),
        status,
        ...(status !== "Absent"
          ? {
              timingId: shift.id,
              checkIn: isLate ? shift.start.replace(":00", ":15") : shift.start,
              checkOut: shift.end,
            }
          : {}),
      });
    });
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
      typeId: "leave-annual",
      start: offset(3),
      end: offset(5),
      reason: "Family vacation",
      status: "Pending",
    },
    {
      id: "leave-2",
      employeeId: "EMP-007",
      type: "Personal",
      typeId: "leave-personal",
      start: offset(1),
      end: offset(1),
      reason: "Personal commitment",
      status: "Pending",
    },
    {
      id: "leave-3",
      employeeId: "EMP-004",
      type: "Sick",
      typeId: "leave-sick",
      start: offset(0),
      end: offset(0),
      reason: "Taking a day to recover",
      status: "Approved",
    },
    {
      id: "leave-4",
      employeeId: "EMP-011",
      type: "Annual",
      typeId: "leave-annual",
      start: offset(7),
      end: offset(9),
      reason: "Planned time off",
      status: "Pending",
    },
  ];
  for (const leave of data.leaves) {
    if (leave.start.slice(0, 4) !== leave.end.slice(0, 4))
      leave.end = `${leave.start.slice(0, 4)}-12-31`;
  }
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

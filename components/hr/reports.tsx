"use client";

import { useState } from "react";
import { Download, Users, Wallet, Clock3, Umbrella } from "lucide-react";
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
import { PageHeading, Panel, Metric, FilterSelect, Empty } from "./shared";
import {
  attendanceFor,
  departmentNames,
  workingDates,
  isEmployed,
  downloadCSV,
  money,
  monthLabel,
  netPay,
  today,
  daysBetween,
  dateKey,
} from "@/lib/hr";

export function ReportsPage() {
  const { data } = useHR();
  const latest = [...data.payrolls]
    .filter((p) => p.status === "Finalized")
    .sort((a, b) => b.month.localeCompare(a.month))[0];
  const [month, setMonth] = useState(latest?.month ?? today().slice(0, 7));
  const [department, setDepartment] = useState("All departments");
  const monthEnd = month
    ? dateKey(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0))
    : "";
  const employees = data.employees.filter(
    (e) =>
      workingDates(data, month).some((day) => isEmployed(e, day)) &&
      (department === "All departments" || e.department === department),
  );
  const run = data.payrolls.find(
    (p) => p.month === month && p.status === "Finalized",
  );
  const payRows =
    run?.rows.filter(
      (r) => department === "All departments" || r.department === department,
    ) ?? [];
  const departments = [
    ...new Set([
      ...departmentNames(data),
      ...(run?.rows.map((r) => r.department) ?? []),
    ]),
  ];
  const recorded = employees.flatMap((e) =>
    workingDates(data, month)
      .filter(
        (day) =>
          day <= today() &&
          isEmployed(e, day) &&
          attendanceFor(data, e.id, day) !== "Unmarked",
      )
      .map((date) => ({ employeeId: e.id, date })),
  );
  const attended = recorded.filter((a) =>
    ["Present", "Remote"].includes(attendanceFor(data, a.employeeId, a.date)),
  ).length;
  const leaveDays = data.leaves
    .filter(
      (l) =>
        l.status === "Approved" &&
        employees.some((e) => e.id === l.employeeId) &&
        l.start <= monthEnd &&
        l.end >= `${month}-01`,
    )
    .reduce(
      (sum, l) =>
        sum +
        Math.max(
          0,
          daysBetween(
            l.start < `${month}-01` ? `${month}-01` : l.start,
            l.end > monthEnd ? monthEnd : l.end,
          ),
        ),
      0,
    );
  const summaries = departments
    .filter((d) => department === "All departments" || department === d)
    .map((d) => {
      const people = employees.filter((e) => e.department === d);
      const ids = new Set(people.map((e) => e.id));
      const records = recorded.filter((a) => ids.has(a.employeeId));
      const present = records.filter((a) =>
        ["Present", "Remote"].includes(
          attendanceFor(data, a.employeeId, a.date),
        ),
      ).length;
      const rows = payRows.filter((r) => r.department === d);
      return {
        department: d,
        people: people.length,
        gross: rows.reduce(
          (s, r) => s + r.salary + r.allowance + r.bonus + (r.overtimePay ?? 0),
          0,
        ),
        deduction: rows.reduce((s, r) => s + r.deduction, 0),
        net: rows.reduce((s, r) => s + netPay(r), 0),
        attendance: records.length
          ? `${Math.round((present / records.length) * 100)}%`
          : "—",
      };
    });
  return (
    <>
      <PageHeading
        title="Reports"
        description="View employee, payroll, attendance, and leave summaries."
      >
        <Button
          variant="outline"
          disabled={!month}
          onClick={() =>
            downloadCSV(`hr-report-${month}.csv`, [
              [
                "Period",
                "Department",
                "Active employees",
                "Gross INR",
                "Deductions INR",
                "Net payroll INR",
                "Attendance",
              ],
              ...summaries.map((s) => [
                month,
                s.department,
                s.people,
                s.gross,
                s.deduction,
                s.net,
                s.attendance,
              ]),
            ])
          }
        >
          <Download size={16} />
          Export report
        </Button>
      </PageHeading>
      <div className="report-filters">
        <div>
          <label htmlFor="report-month">Reporting period</label>
          <Input
            id="report-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </div>
        <div>
          <label>Department</label>
          <FilterSelect
            label="Report department"
            value={department}
            onChange={setDepartment}
            options={["All departments", ...departments]}
          />
        </div>
        <span className="muted ml-auto">
          {month ? monthLabel(month) : "Choose a month"} · {department}
        </span>
      </div>
      <div className="metrics-grid">
        <Metric
          label="Active employees"
          value={employees.length}
          detail="Active employees in this period"
          icon={<Users size={19} />}
        />
        <Metric
          label="Finalized net payroll"
          value={money(payRows.reduce((s, r) => s + netPay(r), 0))}
          detail={
            run
              ? "Total net pay in completed payroll"
              : "No finalized payroll for this period"
          }
          icon={<Wallet size={19} />}
          tone="blue"
        />
        <Metric
          label="Attendance rate"
          value={
            recorded.length
              ? `${Math.round((attended / recorded.length) * 100)}%`
              : "—"
          }
          detail={`${attended} present / ${recorded.length} recorded employee-days`}
          icon={<Clock3 size={19} />}
          tone="green"
        />
        <Metric
          label="Approved leave days"
          value={leaveDays}
          detail="Approved leave in this month"
          icon={<Umbrella size={19} />}
          tone="peach"
        />
      </div>
      <div className="reports-charts">
        <Panel
          title="Payroll by department"
          description="Finalized net salary distribution for the selected month."
        >
          <div className="horizontal-chart">
            {summaries.map((s, i) => (
              <div key={s.department}>
                <div>
                  <span>{s.department}</span>
                  <strong>{money(s.net)}</strong>
                </div>
                <div className="horizontal-track">
                  <span
                    style={{
                      width: `${(s.net / Math.max(...summaries.map((s) => s.net), 1)) * 100}%`,
                      background: `var(--chart-${(i % 5) + 1})`,
                    }}
                  />
                </div>
              </div>
            ))}
            {!run && (
              <p className="muted text-sm">
                Finalize payroll for this month to view salary totals.
              </p>
            )}
          </div>
        </Panel>
        <Panel
          title="Employees by department"
          description="Employees employed during the selected month."
        >
          <div className="horizontal-chart">
            {summaries.map((s) => (
              <div key={s.department}>
                <div>
                  <span>{s.department}</span>
                  <strong>{s.people} people</strong>
                </div>
                <div className="horizontal-track">
                  <span
                    style={{
                      width: `${(s.people / Math.max(...summaries.map((s) => s.people), 1)) * 100}%`,
                      background: "var(--chart-workforce)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <Panel
        title="Department breakdown"
        description="Pay totals come from completed payroll. Employee counts and attendance use the employee records."
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Department</TableHead>
              <TableHead>Active employees</TableHead>
              <TableHead>Gross payroll</TableHead>
              <TableHead>Deductions</TableHead>
              <TableHead>Net payroll</TableHead>
              <TableHead>Attendance rate</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {summaries.map((s) => (
              <TableRow key={s.department}>
                <TableCell className="font-medium">{s.department}</TableCell>
                <TableCell>{s.people}</TableCell>
                <TableCell>{money(s.gross)}</TableCell>
                <TableCell>{money(s.deduction)}</TableCell>
                <TableCell className="font-semibold">{money(s.net)}</TableCell>
                <TableCell>{s.attendance}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!month && <Empty title="Choose a reporting period" />}
      </Panel>
      <p className="muted text-sm">
        Attendance rate = present or remote employee-days ÷ recorded
        employee-days, with approved leave applied. Unmarked dates are excluded.
      </p>
    </>
  );
}

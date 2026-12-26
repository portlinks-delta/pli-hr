"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Users,
  Wallet,
  Clock3,
  Umbrella,
  Plus,
  Download,
  CalendarDays,
  Check,
  X,
  CircleCheck,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { useHR } from "./provider";
import { downloadExcel } from "./excel";
import { PageHeading, Panel, Person, Metric, Empty } from "./shared";
import {
  asDate,
  attendanceFor,
  compactMoney,
  departmentNames,
  isEmployed,
  monthLabel,
  payrollTotal,
  prettyDate,
  today,
  validateLeave,
} from "@/lib/hr";

export function Dashboard() {
  const { data, update } = useHR();
  const departments = departmentNames(data);
  const day = today();
  const [selected, setSelected] = useState<Date | undefined>(asDate(day));
  const active = data.employees.filter(
    (e) => e.status === "Active" && isEmployed(e, day),
  );
  const present = active.filter((e) =>
    ["Present", "Remote"].includes(attendanceFor(data, e.id, day)),
  ).length;
  const onLeave = active.filter(
    (e) => attendanceFor(data, e.id, day) === "On leave",
  ).length;
  const pending = data.leaves.filter((l) => l.status === "Pending");
  const monthly = active.reduce(
    (s, e) => s + e.salary + e.allowance - e.deduction,
    0,
  );
  const history = [...data.payrolls]
    .filter((p) => p.status === "Finalized")
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-3);
  const events = [...data.events]
    .filter((e) => e.date >= day)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);
  const counts = departments.map(
    (d) => active.filter((e) => e.department === d).length,
  );
  const total = counts.reduce((a, b) => a + b, 0);
  const stops = counts.reduce<{ values: string[]; position: number }>(
    (acc, n, i) => {
      const end = acc.position + (total ? (n / total) * 100 : 0);
      acc.values.push(
        `${`var(--chart-${(i % 5) + 1})`} ${acc.position}% ${end}%`,
      );
      acc.position = end;
      return acc;
    },
    { values: [], position: 0 },
  );
  function decide(id: string, approve: boolean) {
    const l = data.leaves.find((l) => l.id === id)!;
    const error = approve ? validateLeave(data, l, true) : "";
    if (error) return toast.error(error);
    if (
      !update((d) => ({
        ...d,
        leaves: d.leaves.map((l) =>
          l.id === id && l.status === "Pending"
            ? { ...l, status: approve ? "Approved" : "Rejected" }
            : l,
        ),
      }))
    )
      return;
    toast.success(approve ? "Leave approved." : "Request declined.");
  }
  return (
    <>
      <PageHeading
        title="Dashboard"
        description="View employee, attendance, leave, and payroll updates."
      >
        <Button
          variant="outline"
          onClick={() =>
            downloadExcel("workspace-overview.xlsx", [
              ["Metric", "Value"],
              ["Active employees", active.length],
              ["Present today", present],
              ["On leave today", onLeave],
              ["Estimated monthly payroll INR", monthly],
              ["Pending requests", pending.length],
            ])
          }
        >
          <Download size={16} />
          Export overview
        </Button>
        <Link className="primary-link" href="/people?new=1">
          <Plus size={16} />
          Add employee
        </Link>
      </PageHeading>
      <div className="overview-date">
        <CalendarDays size={14} />
        {prettyDate(day, {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })}
      </div>
      <div className="metrics-grid">
        <Metric
          label="Total employees"
          value={active.length}
          detail={`${departments.length} departments`}
          icon={<Users size={19} />}
        />
        <Metric
          label="Monthly payroll"
          value={compactMoney(monthly)}
          detail="Estimated from active salaries"
          icon={<Wallet size={19} />}
          tone="blue"
        />
        <Metric
          label="Present today"
          value={`${present} / ${active.length}`}
          detail={`${active.length ? Math.round((present / active.length) * 100) : 0}% of your team is checked in`}
          icon={<Clock3 size={19} />}
          tone="green"
        />
        <Metric
          label="On leave today"
          value={onLeave}
          detail={`${pending.length} leave requests to review`}
          icon={<Umbrella size={19} />}
          tone="peach"
        />
      </div>
      <div className="dashboard-upper">
        <Panel
          title="Payroll overview"
          description="Net pay for the last three completed months"
          action={<span className="subtle-chip">Last 3 finalized months</span>}
        >
          <div className="payroll-chart-top">
            <div>
              <strong>
                {compactMoney(history.reduce((s, p) => s + payrollTotal(p), 0))}
              </strong>
              <span>Total net pay</span>
            </div>
            <span className="chart-legend">
              <i />
              Net payroll
            </span>
          </div>
          <div
            className="payroll-chart"
            role="img"
            aria-label="Net payroll for the last three finalized months"
          >
            {history.length ? (
              <>
                <div className="chart-axis">
                  {[1, 0.75, 0.5, 0.25, 0].map((v) => (
                    <span key={v}>
                      {compactMoney(
                        Math.max(...history.map(payrollTotal)) * 1.15 * v,
                      )}
                    </span>
                  ))}
                </div>
                <div className="chart-plot">
                  <div className="chart-gridlines">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <i key={i} />
                    ))}
                  </div>
                  {history.map((p, i) => (
                    <div className="chart-column" key={p.id}>
                      <div
                        className={`chart-bar bar-${i}`}
                        style={{
                          height: `${(payrollTotal(p) / Math.max(...history.map(payrollTotal), 1)) * 87}%`,
                        }}
                        title={`${monthLabel(p.month)}: ${compactMoney(payrollTotal(p))}`}
                      >
                        <span>{compactMoney(payrollTotal(p))}</span>
                      </div>
                      <label>
                        {prettyDate(`${p.month}-01`, {
                          month: "short",
                          year: "numeric",
                        })}
                      </label>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <Empty title="No finalized payroll yet" />
            )}
          </div>
          <div className="panel-bottom">
            <span>
              <CircleCheck size={15} />
              Previous payroll runs in one place
            </span>
            <Link href="/payroll">
              Manage payroll
              <ChevronRight size={14} />
            </Link>
          </div>
        </Panel>
        <Panel
          title="Team by department"
          description="Number of employees in each department"
        >
          <div className="department-content">
            <div
              className="department-donut"
              style={{
                background: total
                  ? `conic-gradient(${stops.values.join(",")})`
                  : "var(--muted)",
              }}
              role="img"
              aria-label={departments
                .map((d, i) => `${d}: ${counts[i]}`)
                .join(", ")}
            >
              <div>
                <strong>{total}</strong>
                <span>team members</span>
              </div>
            </div>
            <div className="department-legend">
              {departments.map((d, i) => (
                <div key={d}>
                  <span>
                    <i style={{ background: `var(--chart-${(i % 5) + 1})` }} />
                    {d}
                  </span>
                  <strong>
                    {counts[i]}
                    <small>
                      {total ? Math.round((counts[i] / total) * 100) : 0}%
                    </small>
                  </strong>
                </div>
              ))}
            </div>
          </div>
          <div className="panel-bottom">
            <span>Active employees by department</span>
            <Link href="/people">
              View team
              <ChevronRight size={14} />
            </Link>
          </div>
        </Panel>
      </div>
      <div className="dashboard-lower">
        <Panel
          title="Leave requests"
          description="Requests waiting for approval"
          action={
            <Link className="text-link" href="/attendance?tab=leave">
              View all<span className="count-chip">{pending.length}</span>
            </Link>
          }
        >
          <div className="request-list">
            {pending.length ? (
              pending.slice(0, 3).map((l, i) => {
                const e = data.employees.find((e) => e.id === l.employeeId)!;
                return (
                  <div className="request-row" key={l.id}>
                    <Person
                      name={e.name}
                      subtitle={`${l.type} leave · ${prettyDate(l.start, { day: "numeric", month: "short" })}${l.end !== l.start ? ` – ${prettyDate(l.end, { day: "numeric", month: "short" })}` : ""}`}
                      index={i}
                    />
                    <div className="request-actions">
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label={`Approve leave for ${e.name}`}
                        onClick={() => decide(l.id, true)}
                      >
                        <Check size={16} />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label={`Reject leave for ${e.name}`}
                        onClick={() => decide(l.id, false)}
                      >
                        <X size={16} />
                      </Button>
                    </div>
                  </div>
                );
              })
            ) : (
              <Empty
                title="No pending requests"
                description="New leave requests will appear here."
              />
            )}
          </div>
        </Panel>
        <Panel
          title="On the calendar"
          description="Company events and holidays"
          action={
            <Link className="text-link" href="/attendance?tab=calendar">
              View calendar
            </Link>
          }
        >
          <div className="dashboard-calendar">
            <Calendar
              mode="single"
              selected={selected}
              onSelect={setSelected}
              className="mini-calendar"
              modifiers={{ event: data.events.map((e) => asDate(e.date)) }}
              modifiersClassNames={{ event: "calendar-has-event" }}
            />
            <div className="upcoming-list">
              <p className="eyebrow">COMING UP</p>
              {events.map((e) => (
                <Link
                  href={`/attendance?tab=calendar&date=${e.date}`}
                  key={e.id}
                  className="upcoming-event"
                >
                  <span
                    className={`event-date ${e.category === "Holiday" ? "event-holiday" : ""}`}
                  >
                    <small>{prettyDate(e.date, { month: "short" })}</small>
                    <strong>{asDate(e.date).getDate()}</strong>
                  </span>
                  <div>
                    <strong>{e.title}</strong>
                    <span>{e.category} · All day</span>
                  </div>
                </Link>
              ))}
              {!events.length && <p className="muted">No upcoming events.</p>}
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}

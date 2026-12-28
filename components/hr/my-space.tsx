"use client";

import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  CircleCheck,
  CircleDashed,
  CircleX,
  Eye,
  HandCoins,
  LogIn,
  LogOut,
  Printer,
  ReceiptIndianRupee,
  Umbrella,
  UserRound,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useHR } from "./provider";
import { usePreviewEmployee } from "./preview";
import {
  Empty,
  FilterSelect,
  Metric,
  Modal,
  PageHeading,
  PageTabs,
  Panel,
  Status,
} from "./shared";
import { DocumentDetails, UploadForm } from "./documents";
import { MyExtraPay } from "./extra-pay";
import { LoanDetails } from "./loans";
import { MyAttendanceDays, MyLeave } from "./my-requests";
import { PunchTimes } from "./machines";
import { PayslipDetail } from "./payroll";
import {
  asDate,
  attendanceFor,
  attendanceMode,
  dateKey,
  dateRange,
  fileSizeLabel,
  formatTime12h,
  holidayOn,
  isWorkingDay,
  loanSummary,
  money,
  monthEnd,
  monthLabel,
  netPay,
  pendingRequests,
  prettyDate,
  punch,
  requestDayError,
  today,
  validMonth,
  type Employee,
  type EmployeeDocument,
  type HRData,
  type Loan,
  type PayRow,
  type Payroll,
} from "@/lib/hr";

/** Keeps the other query values and changes one. */
function useQueryLink() {
  const params = useSearchParams();
  const path = usePathname();
  return (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    next.delete("apply"); // Opens the leave form once, not on every later link.
    next.set(key, value);
    return `${path}?${next.toString()}`;
  };
}

function EmployeePicker({ employee }: { employee?: Employee }) {
  const { data } = useHR();
  const router = useRouter();
  const link = useQueryLink();
  const active = data.employees.filter((e) => e.status === "Active");
  return (
    <div className="preview-as">
      <UserRound size={16} />
      <span>Preview as</span>
      <FilterSelect
        label="Preview as employee"
        value={employee?.id ?? ""}
        onChange={(id) => router.push(link("employee", id), { scroll: false })}
        options={active.map((e) => ({
          value: e.id,
          label: `${e.name} (${e.code ?? e.id})`,
        }))}
      />
      <small className="muted">Demo view. Employee login comes with the backend.</small>
    </div>
  );
}

function salaryLines(data: HRData, e: Employee) {
  return data.config.payroll.items
    .filter((c) => c.active && Object.hasOwn(e.componentValues ?? {}, c.id))
    .map((c) => {
      const v = e.componentValues![c.id];
      return {
        id: c.id,
        name: c.name,
        kind: c.kind,
        amount: Math.round(c.method === "percent" ? (e.salary * v) / 100 : v),
        note: c.method === "percent" ? `${v}% of basic` : "Fixed",
      };
    });
}

function SalaryView({ employee }: { employee: Employee }) {
  const { data } = useHR();
  const lines = salaryLines(data, employee);
  const earnings = lines.filter((l) => l.kind === "earning");
  const deductions = lines.filter((l) => l.kind === "deduction");
  const gross = employee.salary + employee.allowance;
  return (
    <>
      <div className="metrics-grid three-metrics">
        <Metric label="Monthly gross" value={money(gross)} detail="Basic + allowances" icon={<Wallet size={18} />} />
        <Metric label="Deductions" value={money(employee.deduction)} detail="Per month" icon={<ReceiptIndianRupee size={18} />} tone="peach" />
        <Metric label="Take-home" value={money(gross - employee.deduction)} detail="Before attendance and overtime" icon={<HandCoins size={18} />} tone="green" />
      </div>
      <Panel title="Salary structure" description="Monthly amounts for a full month of attendance.">
        <div className="salary-breakdown">
          <h3>Earnings</h3>
          <div>
            <span>Basic salary</span>
            <strong>{money(employee.salary)}</strong>
          </div>
          {earnings.map((l) => (
            <div key={l.id}>
              <span>
                {l.name} <small className="muted">· {l.note}</small>
              </span>
              <strong>{money(l.amount)}</strong>
            </div>
          ))}
          <div className="salary-subtotal">
            <span>Gross earnings</span>
            <strong>{money(gross)}</strong>
          </div>
          <h3>Deductions</h3>
          {deductions.length ? (
            deductions.map((l) => (
              <div key={l.id}>
                <span>
                  {l.name} <small className="muted">· {l.note}</small>
                </span>
                <strong>{money(l.amount)}</strong>
              </div>
            ))
          ) : (
            <div>
              <span>No deductions</span>
              <strong>{money(0)}</strong>
            </div>
          )}
          <div className="salary-net">
            <span>Net pay</span>
            <strong>{money(gross - employee.deduction)}</strong>
          </div>
        </div>
      </Panel>
    </>
  );
}

function PayslipList({ employee }: { employee: Employee }) {
  const { data } = useHR();
  const [selected, setSelected] = useState<{ row: PayRow; run: Payroll } | null>(null);
  const slips = data.payrolls
    .filter((p) => p.status === "Finalized")
    .sort((a, b) => b.month.localeCompare(a.month))
    .flatMap((run) =>
      run.rows.filter((r) => r.employeeId === employee.id).map((row) => ({ row, run })),
    );
  return (
    <Panel title="Payslips" description={`${slips.length} finalized payslips for ${employee.name}.`}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Month</TableHead>
            <TableHead>Paid days</TableHead>
            <TableHead>Net pay</TableHead>
            <TableHead>Paid on</TableHead>
            <TableHead className="text-right">Payslip</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {slips.map(({ row, run }) => (
            <TableRow key={run.id}>
              <TableCell className="font-medium">{monthLabel(run.month)}</TableCell>
              <TableCell>
                {row.paidDays !== undefined ? `${row.paidDays} / ${row.scheduledDays}` : "—"}
              </TableCell>
              <TableCell className="font-semibold">{money(netPay(row))}</TableCell>
              <TableCell>{run.payDate ? prettyDate(run.payDate) : "—"}</TableCell>
              <TableCell className="text-right">
                <Button
                  variant="outline"
                  aria-label={`View payslip for ${monthLabel(run.month)}`}
                  onClick={() => setSelected({ row, run })}
                >
                  <Eye size={15} />
                  View
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {!slips.length && (
        <Empty title="No payslips yet" description="Payslips appear here after a payroll run is finalized." />
      )}
      <Modal
        wide
        open={selected !== null}
        onOpenChange={(v) => {
          if (!v) setSelected(null);
        }}
        title="Salary payslip"
        description="Print this payslip or save it as a PDF using your browser’s print dialog."
      >
        {selected && <PayslipDetail {...selected} />}
        <div className="form-actions no-print">
          <Button variant="outline" onClick={() => setSelected(null)}>
            Close
          </Button>
          <Button onClick={() => window.print()}>
            <Printer size={16} />
            Print / Save PDF
          </Button>
        </div>
      </Modal>
    </Panel>
  );
}

function LoanList({ employee }: { employee: Employee }) {
  const { data } = useHR();
  const [view, setView] = useState<Loan | null>(null);
  const loans = (data.loans ?? []).filter((l) => l.employeeId === employee.id);
  return (
    <Panel title="My loans" description="The EMI is taken from your salary each month. The balance includes interest.">
      {loans.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Loan</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>EMI</TableHead>
              <TableHead>Repaid</TableHead>
              <TableHead>Balance left</TableHead>
              <TableHead>EMIs left</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loans.map((loan) => {
              const s = loanSummary(data, loan);
              return (
                <TableRow key={loan.id}>
                  <TableCell className="font-medium">{loan.name}</TableCell>
                  <TableCell>{money(loan.amount)}</TableCell>
                  <TableCell>{money(s.emi)}</TableCell>
                  <TableCell>{money(s.repaid)}</TableCell>
                  <TableCell className="font-semibold">{money(s.outstanding)}</TableCell>
                  <TableCell>{s.remaining}</TableCell>
                  <TableCell>
                    <Status value={s.state} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" aria-label={`View loan ${loan.name}`} onClick={() => setView(loan)}>
                      <Eye size={15} />
                      View
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : (
        <Empty title="No loans" description="Loans given by the company appear here." />
      )}
      <Modal
        open={view !== null}
        onOpenChange={(v) => {
          if (!v) setView(null);
        }}
        title={view?.name ?? "Loan"}
        description="Loan and repayment details."
      >
        {view && <LoanDetails loan={view} />}
      </Modal>
    </Panel>
  );
}

function MyPayContent() {
  const { data } = useHR();
  const params = useSearchParams();
  const link = useQueryLink();
  const employee = usePreviewEmployee(data);
  const requested = params.get("tab") ?? "";
  const tab = ["salary", "loans", "advances", "reimbursements"].includes(requested) ? requested : "payslips";
  return (
    <>
      <PageHeading title="My Pay" description="Your payslips, salary, loans, advances and reimbursements.">
        <EmployeePicker employee={employee} />
      </PageHeading>
      <PageTabs
        tabs={[
          { key: "payslips", label: "Payslips" },
          { key: "salary", label: "Salary" },
          { key: "loans", label: "Loans" },
          { key: "advances", label: "Advances" },
          { key: "reimbursements", label: "Reimbursements" },
        ]}
        value={tab}
        label="My pay sections"
        href={(key) => link("tab", key)}
      />
      {!employee ? (
        <Empty title="No employees yet" description="Add an employee in People to preview their pay." />
      ) : tab === "salary" ? (
        <SalaryView employee={employee} />
      ) : tab === "loans" ? (
        <LoanList employee={employee} />
      ) : tab === "advances" ? (
        <MyExtraPay kind="advance" employee={employee} />
      ) : tab === "reimbursements" ? (
        <MyExtraPay kind="reimbursement" employee={employee} />
      ) : (
        <PayslipList employee={employee} />
      )}
    </>
  );
}

const dayStatus = {
  Present: { label: "Present", tone: "present" },
  Remote: { label: "Remote", tone: "remote" },
  Absent: { label: "Absent", tone: "absent" },
  "On leave": { label: "Leave", tone: "leave" },
  Unmarked: { label: "Unmarked", tone: "unmarked" },
} as const;

function recentMonths(count = 12) {
  const now = asDate(today());
  return Array.from({ length: count }, (_, i) =>
    dateKey(new Date(now.getFullYear(), now.getMonth() - i, 1)).slice(0, 7),
  );
}

function TodayPunch({ employee }: { employee: Employee }) {
  const { data, update } = useHR();
  const day = today();
  const byMachine = attendanceMode(data) === "machine";
  const blocked = requestDayError(data, employee.id, day);
  const status = attendanceFor(data, employee.id, day);
  const record = ["Present", "Remote"].includes(status)
    ? data.attendance.find((a) => a.employeeId === employee.id && a.date === day)
    : undefined;
  function mark(action: "in" | "out") {
    if (update((d) => punch(d, employee.id, day, action)))
      toast.success(action === "in" ? "Checked in." : "Checked out.");
  }
  return (
    <section className="quick-punch-card" aria-label="Mark attendance">
      <div className="quick-punch-info">
        <div className="quick-punch-title">
          <strong>
            {byMachine ? "Attendance" : "Mark attendance"} for today (
            {prettyDate(day)})
          </strong>
          {status !== "Unmarked" && <Status value={status} />}
        </div>
        <p className="muted text-sm">
          {blocked ||
            (record?.checkIn
              ? `Checked in at ${formatTime12h(record.checkIn)}${
                  record.checkOut
                    ? ` · Checked out at ${formatTime12h(record.checkOut)}`
                    : " · Not checked out yet"
                }`
              : status === "Absent"
                ? byMachine
                  ? "You are marked absent."
                  : "You are marked absent. Check in if this is wrong."
                : "Not marked yet.")}
        </p>
        <PunchTimes data={data} employeeId={employee.id} date={day} />
      </div>
      <div className="quick-punch-controls">
        {byMachine ? (
          <span className="muted text-sm">
            Attendance is recorded by the punch machine.
          </span>
        ) : record?.checkIn ? (
          <Button disabled={!!blocked} onClick={() => mark("out")}>
            <LogOut size={16} />
            {record.checkOut ? "Update check-out" : "Check out"}
          </Button>
        ) : (
          <Button disabled={!!blocked} onClick={() => mark("in")}>
            <LogIn size={16} />
            Check in
          </Button>
        )}
      </div>
    </section>
  );
}

function MyAttendanceContent() {
  const { data } = useHR();
  const params = useSearchParams();
  const router = useRouter();
  const link = useQueryLink();
  const employee = usePreviewEmployee(data);
  const recent = recentMonths();
  const requested = params.get("month") ?? "";
  const month = validMonth(requested) ? requested : recent[0];
  // An older month opened with the arrows still needs an entry in the list.
  const months = recent.includes(month) ? recent : [...recent, month].sort().reverse();
  const openMonth = (m: string) => router.push(link("month", m), { scroll: false });
  const step = (by: number) =>
    openMonth(dateKey(new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + by, 1)).slice(0, 7));
  const now = today();
  const days = dateRange(`${month}-01`, monthEnd(month));
  const lead = (asDate(days[0]).getDay() + 6) % 7; // Monday first
  const cells = employee
    ? days.map((day) => {
        const record = data.attendance.find((a) => a.employeeId === employee.id && a.date === day);
        const holiday = holidayOn(data, day);
        const future = day > now;
        const off = !isWorkingDay(data, day);
        const status = attendanceFor(data, employee.id, day);
        return { day, record, holiday, future, off, status };
      })
    : [];
  const counted = cells.filter((c) => !c.future && (!c.off || c.record));
  const count = (s: string) => counted.filter((c) => c.status === s).length;
  const tab = params.get("tab") === "leave" ? "leave" : "attendance";
  // Days with a correction or leave request that HR has not decided yet.
  const waiting = (day: string) =>
    !!employee &&
    isWorkingDay(data, day) &&
    (pendingRequests(data, employee.id).some((r) => r.date === day) ||
      data.leaves.some(
        (l) => l.employeeId === employee.id && l.status === "Pending" && l.start <= day && l.end >= day,
      ));
  return (
    <>
      <PageHeading title="My Attendance" description="Your attendance, leave, and requests to HR.">
        <EmployeePicker employee={employee} />
        {tab === "attendance" && (
          <FilterSelect
            label="Attendance month"
            value={month}
            onChange={openMonth}
            options={months.map((m) => ({ value: m, label: monthLabel(m) }))}
          />
        )}
      </PageHeading>
      <PageTabs
        tabs={[
          { key: "attendance", label: "Attendance" },
          { key: "leave", label: "Leave" },
        ]}
        value={tab}
        label="My attendance sections"
        href={(key) => link("tab", key)}
      />
      {!employee ? (
        <Empty title="No employees yet" description="Add an employee in People to preview their attendance." />
      ) : tab === "leave" ? (
        <MyLeave key={employee.id} employee={employee} startApplying={params.get("apply") === "1"} />
      ) : (
        <>
          <TodayPunch key={employee.id} employee={employee} />
          <div className="metrics-grid">
            <Metric label="Present" value={count("Present") + count("Remote")} detail={`${count("Remote")} remote`} icon={<CircleCheck size={18} />} tone="green" />
            <Metric label="Absent" value={count("Absent")} detail="Unpaid unless corrected" icon={<CircleX size={18} />} tone="peach" />
            <Metric label="On leave" value={count("On leave")} detail="Approved leave" icon={<Umbrella size={18} />} />
            <Metric label="Unmarked" value={count("Unmarked")} detail="Working days with no record" icon={<CircleDashed size={18} />} tone="peach" />
          </div>
          <Panel
            className="month-panel"
            title={monthLabel(month)}
            description={employee.name}
            action={
              <div className="heading-actions">
                <Button variant="outline" size="icon" aria-label="Previous month" onClick={() => step(-1)}>
                  <ArrowLeft size={16} />
                </Button>
                <Button variant="outline" size="icon" aria-label="Next month" disabled={month >= recent[0]} onClick={() => step(1)}>
                  <ArrowRight size={16} />
                </Button>
                <Button variant="outline" disabled={month === recent[0]} onClick={() => openMonth(recent[0])}>
                  Today
                </Button>
                <Button variant="outline" onClick={() => router.push(link("tab", "leave"), { scroll: false })}>
                  View leaves taken
                </Button>
                <Button onClick={() => router.push(`${link("tab", "leave")}&apply=1`, { scroll: false })}>
                  Apply leave
                </Button>
              </div>
            }
          >
            <div className="month-grid" role="grid" aria-label={`Attendance for ${monthLabel(month)}`}>
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <span key={d} className="month-grid-head" role="columnheader">
                  {d}
                </span>
              ))}
              {Array.from({ length: lead }, (_, i) => (
                <span key={`blank-${i}`} className="month-cell blank" />
              ))}
              {cells.map((c) => {
                const info = dayStatus[c.status];
                const tone = c.future ? "future" : c.off && !c.record ? "off" : info.tone;
                return (
                  <div
                    key={c.day}
                    role="gridcell"
                    className={`month-cell ${tone} ${waiting(c.day) ? "border-dashed! border-(--warning)!" : ""}`}
                  >
                    <span className="month-cell-day">{Number(c.day.slice(8))}</span>
                    {waiting(c.day) && <small>Waiting</small>}
                    {c.future ? null : c.off && !c.record ? (
                      <small>{c.holiday?.title ?? "Off"}</small>
                    ) : (
                      <>
                        <strong>{info.label}</strong>
                        {c.record?.checkIn && (
                          <small>
                            {formatTime12h(c.record.checkIn)}
                            {c.record.checkOut ? ` – ${formatTime12h(c.record.checkOut)}` : ""}
                          </small>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </Panel>
          <MyAttendanceDays key={employee.id} employee={employee} days={days} />
        </>
      )}
    </>
  );
}

function MyDocumentsContent() {
  const { data } = useHR();
  const employee = usePreviewEmployee(data);
  const [view, setView] = useState<EmployeeDocument | null>(null);
  const documents = (data.documents ?? []).filter((d) => d.employeeId === employee?.id);
  return (
    <>
      <PageHeading title="My Documents" description="Your ID proofs, letters and other documents.">
        <EmployeePicker employee={employee} />
      </PageHeading>
      {!employee ? (
        <Empty title="No employees yet" description="Add an employee in People to preview their documents." />
      ) : (
        <>
          <UploadForm key={employee.id} ownerId={employee.id} />
          <Panel title="Saved documents" description="HR can also add documents here. To remove one, ask HR.">
            {documents.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Document</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Added</TableHead>
                    <TableHead className="text-right">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {documents.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell>
                        <div className="document-name">
                          <strong>{d.description || d.fileName}</strong>
                          <small className="muted">
                            {d.description && `${d.fileName} · `}
                            {fileSizeLabel(d.size)}
                          </small>
                        </div>
                      </TableCell>
                      <TableCell>{d.category}</TableCell>
                      <TableCell>{prettyDate(d.uploadedOn)}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" aria-label={`View ${d.fileName}`} onClick={() => setView(d)}>
                          <Eye size={15} />
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <Empty title="No documents yet" description="Add your first document above." />
            )}
          </Panel>
          <Modal
            open={view !== null}
            onOpenChange={(v) => {
              if (!v) setView(null);
            }}
            title="Document details"
            description="The file is stored only in this browser."
          >
            {view && <DocumentDetails document={view} employeeName={employee.name} />}
          </Modal>
        </>
      )}
    </>
  );
}

export function MyDocumentsPage() {
  return (
    <Suspense fallback={<p>Loading documents…</p>}>
      <MyDocumentsContent />
    </Suspense>
  );
}

export function MyPayPage() {
  return (
    <Suspense fallback={<p>Loading pay…</p>}>
      <MyPayContent />
    </Suspense>
  );
}

export function MyAttendancePage() {
  return (
    <Suspense fallback={<p>Loading attendance…</p>}>
      <MyAttendanceContent />
    </Suspense>
  );
}

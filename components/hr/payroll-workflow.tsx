"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ChevronDown,
  Download,
  Plus,
  Wallet,
  Users,
  CircleCheck,
  ReceiptText,
  Settings2,
  RefreshCw,
  RotateCcw,
  Trash2,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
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
import { RequestedBy, useActor } from "./preview";
import { downloadExcel } from "./excel";
import { BulkImport } from "./bulk-import";
import { CustomInputs } from "./custom-inputs";
import {
  customValuesError,
  currentCustomValues,
  customSnapshot,
  dropPayrollRequests,
  fieldsFor,
  gatePayrollEdits,
  pendingEdits,
  pendingFinalize,
  requestFinalize,
  workflowFor,
  type HRData,
} from "@/lib/hr";
import {
  PageHeading,
  Panel,
  Metric,
  Status,
  Person,
  Empty,
  Modal,
  SearchInput,
  MonthPicker,
  Field,
} from "./shared";
import {
  lastMonth,
  makePayroll,
  money,
  monthLabel,
  netPay,
  payrollTotal,
  payrollIssues,
  payrollSourceKey,
  prettyDate,
  today,
  validMonth,
  workingDates,
  type PayRow,
  type Payroll,
  payrollTemplate,
  importPayrollAdjustments,
} from "@/lib/hr";

function exportPayroll(p: Payroll, data: HRData) {
  const extraLabels =
    p.status === "Finalized"
      ? [
          ...new Set(
            p.rows.flatMap((r) => r.customSnapshot?.map((f) => f.label) ?? []),
          ),
        ]
      : fieldsFor(data, "payroll").map((f) => f.label);
  downloadExcel(`payroll-${p.month}.xlsx`, [
    [
      "Employee ID",
      "Name",
      "Department",
      "Scheduled days",
      "Paid days",
      "Unpaid days",
      "Basic INR",
      "Earnings INR",
      "Bonus INR",
      "Overtime hours",
      "Overtime INR",
      "Deductions INR",
      "Net INR",
      "Status",
      ...extraLabels.map((label) => `${label} (extra)`),
    ],
    ...p.rows.map((r) => [
      r.employeeId,
      r.name,
      r.department,
      r.scheduledDays ?? "",
      r.paidDays ?? "",
      r.unpaidDays ?? "",
      r.salary,
      r.allowance,
      r.bonus,
      r.overtimeHours ?? 0,
      r.overtimePay ?? 0,
      r.deduction,
      netPay(r),
      p.status,
      ...extraLabels.map(
        (label) =>
          (p.status === "Finalized"
            ? r.customSnapshot
            : customSnapshot(data, "payroll", r.customValues)
          )?.find((f) => f.label === label)?.value ?? "",
      ),
    ]),
  ]);
}
function ReviewPay({
  row,
  run,
  close,
}: {
  row: PayRow;
  run: Payroll;
  close: () => void;
}) {
  const { data, update } = useHR();
  const actor = useActor();
  const needsApproval = !!workflowFor(data, "edit-payroll");
  const [form, setForm] = useState(() => structuredClone(row));
  const [error, setError] = useState("");
  const earnings =
    form.items
      ?.filter((i) => i.kind === "earning")
      .reduce((s, i) => s + i.amount, 0) ?? form.allowance;
  const deductions =
    form.items
      ?.filter((i) => i.kind === "deduction")
      .reduce((s, i) => s + i.amount, 0) ?? form.deduction;
  const updated = {
    ...form,
    allowance: Math.round(earnings),
    deduction: Math.round(deductions),
    overtimePay: Math.round(
      (form.overtimeHours ?? 0) * (form.overtimeRate ?? 0),
    ),
  };
  function submit(e: FormEvent) {
    e.preventDefault();
    let sent = false;
    const fieldError = customValuesError(
      data,
      "payroll",
      form.customValues ?? {},
      row.customValues ?? {},
    );
    if (fieldError) return setError(fieldError);
    if (
      [
        updated.salary,
        updated.bonus,
        earnings,
        deductions,
        updated.overtimeHours ?? 0,
        ...(updated.items?.map((i) => i.amount) ?? []),
      ].some((n) => !Number.isFinite(n) || n < 0) ||
      netPay(updated) < 0
    )
      return setError(
        "Use nonnegative amounts. Deductions cannot exceed total earnings.",
      );
    if ((updated.overtimeHours ?? 0) > 744)
      return setError("Overtime cannot exceed 744 hours in a month.");
    if (
      update((d) => {
        const current = d.payrolls.find((p) => p.id === run.id);
        if (
          !current ||
          current.status !== "Draft" ||
          current.sourceKey !== run.sourceKey
        )
          throw new Error("The draft changed. Open this payroll review again.");
        const next = {
          ...d,
          payrolls: d.payrolls.map((p) =>
            p.id === run.id
              ? {
                  ...p,
                  rows: p.rows.map((r) =>
                    r.employeeId === row.employeeId ? updated : r,
                  ),
                }
              : p,
          ),
        };
        const gated = gatePayrollEdits(d, next, run.id, actor?.id ?? "");
        sent = gated !== next;
        return gated;
      })
    ) {
      toast.success(
        sent
          ? "Sent for approval. The payroll changes once it is approved."
          : needsApproval
            ? "No amounts were changed."
            : "Payroll amounts updated.",
      );
      close();
    }
  }
  return (
    <form onSubmit={submit} className="form-stack">
      <div className="info-strip">
        <span>
          {row.name} · {row.department}
        </span>
        <span>
          {row.paidDays ?? "—"} paid / {row.scheduledDays ?? "—"} working days
        </span>
      </div>
      <p className="muted text-sm">
        These amounts already include attendance proration. You can adjust them
        before finalizing. Recalculating the draft will replace manual
        adjustments.
      </p>
      <Field label="Earned basic salary (INR)">
        <Input
          aria-label="Earned basic salary"
          required
          type="number"
          min="0"
          step="1"
          value={form.salary}
          onChange={(e) => setForm({ ...form, salary: Number(e.target.value) })}
        />
      </Field>
      {form.items?.map((item, i) => (
        <Field
          key={item.componentId}
          label={`${item.name} · ${item.kind === "earning" ? "earning" : "deduction"}${item.method === "percent" ? ` (${item.rate}% of basic before manual adjustments)` : ""}`}
        >
          <Input
            aria-label={`${item.name} amount`}
            required
            type="number"
            min="0"
            step="1"
            value={item.amount}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                items: f.items!.map((v, at) =>
                  at === i ? { ...v, amount: Number(e.target.value) } : v,
                ),
              }))
            }
          />
        </Field>
      ))}
      <Field label="Bonus (INR)">
        <Input
          aria-label="Bonus"
          type="number"
          required
          min="0"
          step="1"
          value={form.bonus}
          onChange={(e) => setForm({ ...form, bonus: Number(e.target.value) })}
        />
      </Field>
      {data.config.payroll.overtimeEnabled && (
        <div className="form-grid">
          <Field label="Overtime hours">
            <Input
              aria-label="Overtime hours"
              type="number"
              min="0"
              max="744"
              step="any"
              value={form.overtimeHours ?? 0}
              onChange={(e) =>
                setForm({ ...form, overtimeHours: Number(e.target.value) })
              }
            />
          </Field>
          <Field label="Overtime pay">
            <Input
              aria-label="Overtime pay"
              readOnly
              value={`${money(updated.overtimePay)} (${money(form.overtimeRate ?? 0)}/hour)`}
            />
          </Field>
        </div>
      )}
      <div className="info-strip">
        <span>Net pay</span>
        <strong>{money(netPay(updated))}</strong>
      </div>
      <CustomInputs
        scope="payroll"
        values={form.customValues}
        onChange={(customValues) => setForm({ ...form, customValues })}
      />
      {needsApproval && <RequestedBy />}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="form-actions">
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button type="submit">
          {needsApproval ? "Send for approval" : "Save payroll amounts"}
        </Button>
      </div>
    </form>
  );
}

export function PayrollPage() {
  const { data, update } = useHR();
  const [month, setMonth] = useState(lastMonth());
  const [search, setSearch] = useState("");
  const [action, setAction] = useState<
    "finalize" | "recalculate" | "reopen" | "delete" | null
  >(null);
  const [review, setReview] = useState<string | null>(null);
  const run = data.payrolls.find((p) => p.month === month);
  const rows =
    run?.rows.filter((r) =>
      `${r.name} ${r.department}`.toLowerCase().includes(search.toLowerCase()),
    ) ?? [];
  const stale =
    !!run &&
    run.status === "Draft" &&
    run.sourceKey !== payrollSourceKey(data, month);
  const issues = run?.status === "Draft" ? payrollIssues(data, run) : [];
  const preview =
    action === "recalculate" && validMonth(month)
      ? makePayroll(data, month)
      : null;
  const actor = useActor();
  const finalizeNeedsApproval = !!workflowFor(data, "finalize-payroll");
  const waitingFinal = run && pendingFinalize(data, run.id);
  const waitingEdits = run ? pendingEdits(data, run.id).length : 0;
  const finalizeLabel = (label: string) =>
    waitingFinal
      ? "Waiting for approval"
      : finalizeNeedsApproval
        ? "Send for approval"
        : label;
  const reviewed = run?.rows.find((r) => r.employeeId === review);
  function create() {
    if (!validMonth(month)) return toast.error("Choose a valid payroll month.");
    if (!workingDates(data, month).length)
      return toast.error("No working days are configured in this month.");
    const draft = makePayroll(data, month);
    if (!draft.rows.length)
      return toast.error("No employees are eligible for this month.");
    if (
      update((d) => {
        if (d.payrolls.some((p) => p.month === month))
          throw new Error("A payroll run already exists for this month.");
        return { ...d, payrolls: [...d.payrolls, makePayroll(d, month)] };
      })
    )
      toast.success("Payroll draft created.");
  }
  function syncAttendance() {
    if (!validMonth(month)) return toast.error("Choose a valid payroll month.");
    if (!run) {
      create();
      return;
    }
    if (run.status !== "Draft")
      return toast.error("Reopen this payroll before syncing attendance.");
    if (
      update((d) => {
        const current = d.payrolls.find((p) => p.id === run.id);
        if (!current || current.status !== "Draft")
          throw new Error("Only draft runs can sync attendance.");
        const fresh = makePayroll(d, current.month);
        return {
          ...d,
          payrolls: d.payrolls.map((p) =>
            p.id === run.id
              ? {
                  ...fresh,
                  id: current.id,
                  reopened: current.reopened,
                  rows: fresh.rows.map((r) => {
                    const prev = current.rows.find(
                      (old) => old.employeeId === r.employeeId,
                    );
                    if (!prev) return r;
                    return {
                      ...r,
                      bonus: prev.bonus,
                      overtimeHours: prev.overtimeHours ?? 0,
                      overtimePay: prev.overtimePay ?? 0,
                      customValues: r.customValues ?? prev.customValues,
                    };
                  }),
                }
              : p,
          ),
        };
      })
    ) {
      toast.success("Attendance synced into payroll.");
    }
  }
  const monthWorkDays = validMonth(month) ? workingDates(data, month).length : 0;
  const missingEntriesCount =
    run?.rows.reduce((s, r) => s + (r.missingDates?.length ?? 0), 0) ?? 0;
  // The earliest day still to be marked, so Attendance opens where work is needed.
  const firstMissing =
    run?.rows.flatMap((r) => r.missingDates ?? []).sort()[0] ?? `${month}-01`;
  const totalUnpaidDays =
    run?.rows.reduce((s, r) => s + (r.unpaidDays ?? 0), 0) ?? 0;
  const step1Done =
    !!run && (run.status === "Finalized" || (!stale && missingEntriesCount === 0));
  const step2Done = !!run && (run.status === "Finalized" || issues.length === 0);
  const step3Done = run?.status === "Finalized";
  function apply() {
    if (!run || !action) return;
    const saved = update((d) => {
      const current = d.payrolls.find((p) => p.id === run.id);
      if (!current) throw new Error("This payroll run no longer exists.");
      if (action === "delete") {
        if (current.status !== "Draft")
          throw new Error("Only draft runs can be deleted.");
        return dropPayrollRequests(
          { ...d, payrolls: d.payrolls.filter((p) => p.id !== run.id) },
          run.id,
        );
      }
      if (action === "reopen") {
        if (current.status !== "Finalized")
          throw new Error("This payroll is already a draft.");
        return {
          ...d,
          payrolls: d.payrolls.map((p) =>
            p.id === run.id
              ? {
                  ...p,
                  status: "Draft",
                  sourceKey: undefined,
                  finalizedAt: undefined,
                  reopened: true,
                  rows: p.rows.map(r => ({ ...r, customValues: currentCustomValues(d, 'payroll', r.customValues) })),
                }
              : p,
          ),
        };
      }
      if (current.status !== "Draft")
        throw new Error("Reopen this payroll before changing it.");
      if (action === "recalculate")
        return {
          ...d,
          payrolls: d.payrolls.map((p) =>
            p.id === run.id
              ? {
                  ...makePayroll(d, current.month),
                  id: current.id,
                  reopened: current.reopened,
                }
              : p,
          ),
        };
      return requestFinalize(d, run.id, actor?.id ?? "");
    });
    if (saved) {
      toast.success(
        action === "finalize"
          ? finalizeNeedsApproval
            ? "Payroll sent for approval."
            : "Payroll finalized. Payslips are ready."
          : action === "reopen"
            ? "Payroll reopened. Recalculate and review before finalizing again."
            : action === "delete"
              ? "Draft payroll deleted."
              : "Payroll recalculated. Review the new amounts.",
      );
      setAction(null);
    }
  }
  const description =
    action === "reopen"
      ? "This withdraws the current payslips and returns the run to a draft. Recalculate, review, and finalize again to replace them."
      : action === "recalculate"
        ? "This replaces all draft salary amounts, bonuses, and overtime entries using the latest employee data, settings, and attendance."
        : action === "delete"
          ? "This permanently removes the draft and its salary rows. It does not delete employees or attendance."
          : finalizeNeedsApproval
            ? "Approvers review these amounts. The last approval locks them and generates payslips for this month."
            : "This locks the reviewed amounts and generates payslips for this month.";
  return (
    <>
      <PageHeading
        title="Payroll"
        description="Calculate monthly pay from employee salaries and completed attendance."
      >
        <Link className="outline-link" href="/settings?tab=payroll">
          <Settings2 size={16} />
          Payroll settings
        </Link>
        <Link className="outline-link" href="/payslips">
          <ReceiptText size={16} />
          View payslips
        </Link>
      </PageHeading>
      <div className="payroll-month-bar">
        <div>
          <span className="muted">Payroll month</span>
          <MonthPicker
            label="Payroll month"
            value={month}
            onChange={(next) => {
              setMonth(next);
              setSearch("");
            }}
          />
        </div>
        {run ? (
          <Status value={run.status} />
        ) : (
          <span className="muted">No payroll run yet</span>
        )}
        <div className="ml-auto heading-actions">
          {run ? (
            <>
              <Button
                variant="outline"
                onClick={() => exportPayroll(run, data)}
              >
                <Download size={16} />
                Export Excel
              </Button>
              <BulkImport
                label="Import adjustments"
                title={`Import payroll adjustments · ${month}`}
                description="Update bonus, overtime hours, and salary item amounts for this draft from an Excel file. The template lists every employee in the run. Blank cells keep the current value."
                templateName={`payroll-${month}-adjustments.xlsx`}
                template={(d) => payrollTemplate(d, month)}
                run={(d, table) => importPayrollAdjustments(d, table, month)}
                disabled={run.status !== "Draft" || !!waitingFinal}
                disabledReason={
                  waitingFinal
                    ? "This payroll is waiting for final approval."
                    : "Reopen this payroll to import adjustments."
                }
                approval={
                  workflowFor(data, "edit-payroll")
                    ? {
                        note: "These changes will be sent for approval. The payroll changes once they are approved.",
                        gate: (before, after) =>
                          gatePayrollEdits(before, after, run.id, actor?.id ?? ""),
                      }
                    : undefined
                }
              />
              {run.status === "Draft" ? (
                <>
                  <Button
                    variant="outline"
                    onClick={() => setAction("recalculate")}
                  >
                    <RefreshCw size={16} />
                    Recalculate
                  </Button>
                  <Button
                    variant="outline"
                    aria-label="Delete draft payroll"
                    onClick={() => setAction("delete")}
                  >
                    <Trash2 size={16} />
                    Delete draft
                  </Button>
                  <Button
                    disabled={issues.length > 0 || !!waitingFinal || waitingEdits > 0}
                    onClick={() => setAction("finalize")}
                  >
                    <CircleCheck size={16} />
                    {finalizeLabel("Finalize payroll")}
                  </Button>
                </>
              ) : (
                <Button onClick={() => setAction("reopen")}>
                  <RotateCcw size={16} />
                  Reopen payroll
                </Button>
              )}
            </>
          ) : (
            <Button disabled={!validMonth(month)} onClick={create}>
              <Plus size={16} />
              Create payroll draft
            </Button>
          )}
        </div>
      </div>
      <div className="payroll-stepper" aria-label="Payroll workflow steps">
        <div className={`payroll-step ${step1Done ? "done" : "current"}`}>
          <span className="payroll-step-num">1</span>
          <div>
            <strong>Sync attendance</strong>
            <small>
              {!run
                ? `${monthWorkDays} working days in ${validMonth(month) ? monthLabel(month) : "month"}`
                : stale
                  ? "Attendance changed · click Sync"
                  : missingEntriesCount > 0
                    ? `${missingEntriesCount} missing entries`
                    : `${monthWorkDays} working days synced`}
            </small>
          </div>
          {(!run || run.status === "Draft") && (
            <Button
              type="button"
              size="sm"
              variant={stale || !run ? "default" : "outline"}
              onClick={syncAttendance}
            >
              <RefreshCw size={14} />
              Sync attendance into payroll
            </Button>
          )}
        </div>
        <div
          className={`payroll-step ${
            step3Done ? "done" : step1Done ? "current" : ""
          }`}
        >
          <span className="payroll-step-num">2</span>
          <div>
            <strong>Review salaries</strong>
            <small>
              {run
                ? `${run.rows.length} employees · ${totalUnpaidDays} unpaid days`
                : "Create or sync draft first"}
            </small>
          </div>
        </div>
        <div
          className={`payroll-step ${
            step3Done ? "done" : step2Done ? "current" : ""
          }`}
        >
          <span className="payroll-step-num">3</span>
          <div>
            <strong>Finalize & pay</strong>
            <small>
              {step3Done
                ? "Payslips generated"
                : run
                  ? "Bank transfer · Prototype"
                  : "Pending review"}
            </small>
          </div>
        </div>
      </div>
      <div className="metrics-grid three-metrics">
        <Metric
          label="Net payroll"
          value={money(run ? payrollTotal(run) : 0)}
          detail={validMonth(month) ? monthLabel(month) : "Choose a month"}
          icon={<Wallet size={19} />}
        />
        <Metric
          label="Employees in this run"
          value={run?.rows.length ?? 0}
          detail={
            run?.payDate
              ? `Payday: ${prettyDate(run.payDate)}`
              : "Eligible employees in the selected month"
          }
          icon={<Users size={19} />}
          tone="blue"
        />
        <Metric
          label="Total deductions"
          value={money(run?.rows.reduce((s, r) => s + r.deduction, 0) ?? 0)}
          detail="Configured and reviewed deductions"
          icon={<ReceiptText size={19} />}
          tone="peach"
        />
      </div>
      {(waitingFinal || waitingEdits > 0) && (
        <div className="info-strip mb-4">
          <span>
            {waitingFinal
              ? "This payroll is waiting for final approval. Editing is paused."
              : `${waitingEdits} payroll ${waitingEdits === 1 ? "edit is" : "edits are"} waiting for approval. Finalize after they are decided.`}
          </span>
          <Link className="text-link" href="/approvals">
            Open approvals
          </Link>
        </div>
      )}
      {issues.length > 0 && (
        <Panel
          title="Before you finalize"
          description="Complete these checks, then review the payroll amounts."
        >
          <div className="settings-form">
            <ul className="issue-list">
              {issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
            <div className="heading-actions">
              <Link
                className="outline-link"
                href={`/attendance?date=${firstMissing}`}
              >
                Open attendance
              </Link>
              {stale && (
                <Button onClick={() => setAction("recalculate")}>
                  Recalculate draft
                </Button>
              )}
            </div>
            {run!.rows.some((r) => r.missingDates?.length) && (
              <Collapsible className="missing-attendance">
                <CollapsibleTrigger render={<Button variant="link" />}>
                  View missing attendance by employee
                  <ChevronDown size={14} />
                </CollapsibleTrigger>
                <CollapsibleContent>
                {run!.rows
                  .filter((r) => r.missingDates?.length)
                  .map((r) => (
                    <Link
                      key={r.employeeId}
                      href={`/attendance?date=${r.missingDates![0]}&employee=${r.employeeId}`}
                    >
                      <span>{r.name}</span>
                      <span>
                        {r.missingDates!.length} missing days · from{" "}
                        {prettyDate(r.missingDates![0])}
                      </span>
                    </Link>
                  ))}
                </CollapsibleContent>
              </Collapsible>
            )}
          </div>
        </Panel>
      )}
      <Panel
        title={
          validMonth(month) ? `${monthLabel(month)} payroll` : "Payroll details"
        }
        description={
          run?.status === "Finalized"
            ? "Finalized payslips keep these saved amounts until the run is reopened."
            : "Paid working days determine earned salary. Review each employee before finalizing."
        }
      >
        {run ? (
          <>
            <div className="table-toolbar">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search payroll employees…"
              />
              <span className="muted text-sm">All amounts in INR</span>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Paid / working days</TableHead>
                  <TableHead>Earned basic</TableHead>
                  <TableHead>Other earnings</TableHead>
                  <TableHead>Deductions</TableHead>
                  <TableHead>Net pay</TableHead>
                  {run.status === "Draft" && (
                    <TableHead className="text-right">Review</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow key={r.employeeId}>
                    <TableCell>
                      <Person name={r.name} subtitle={r.department} index={i} />
                    </TableCell>
                    <TableCell>
                      {r.paidDays === undefined
                        ? "Recorded payroll"
                        : `${r.paidDays} / ${r.scheduledDays}`}
                      {!!r.unpaidDays && (
                        <span className="person-subtitle">
                          {r.unpaidDays} unpaid
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{money(r.salary)}</TableCell>
                    <TableCell>
                      {money(r.allowance + r.bonus + (r.overtimePay ?? 0))}
                    </TableCell>
                    <TableCell>{money(r.deduction)}</TableCell>
                    <TableCell
                      className={
                        netPay(r) < 0
                          ? "payroll-error font-semibold"
                          : "font-semibold"
                      }
                    >
                      {money(netPay(r))}
                    </TableCell>
                    {run.status === "Draft" && (
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          disabled={stale || !!waitingFinal}
                          aria-label={`Review payroll for ${r.name}`}
                          onClick={() => setReview(r.employeeId)}
                        >
                          <Pencil size={15} />
                          Review
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {!rows.length && <Empty title="No matching employees" />}
            <div className="payroll-total">
              <span>Total net payroll · {run.rows.length} employees</span>
              <strong>{money(payrollTotal(run))}</strong>
            </div>
            <div className="payout-summary-card">
              <div>
                <strong>
                  {run.status === "Finalized"
                    ? "Payout finalized · Payslips ready"
                    : "Prototype payout summary"}
                </strong>
                <p className="muted text-sm">
                  Bank transfer (Prototype) · Payday{" "}
                  {run.payDate ? prettyDate(run.payDate) : "End of month"} ·{" "}
                  {run.rows.length} employees
                </p>
              </div>
              <div className="heading-actions">
                {run.status === "Finalized" ? (
                  <Link className="primary-link" href="/payslips">
                    View & print payslips
                  </Link>
                ) : (
                  <Button
                    disabled={issues.length > 0 || !!waitingFinal || waitingEdits > 0}
                    onClick={() => setAction("finalize")}
                  >
                    <CircleCheck size={16} />
                    {finalizeLabel("Finalize & pay")}
                  </Button>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="payroll-empty">
            <span className="big-icon">
              <Wallet size={30} />
            </span>
            <h2>No payroll for this month</h2>
            <p>
              Create a draft using current employee salaries, attendance, and
              payroll settings.
            </p>
            <Button disabled={!validMonth(month)} onClick={create}>
              <Plus size={16} />
              Create payroll draft
            </Button>
          </div>
        )}
      </Panel>
      <Panel
        title="Payroll history"
        description="Open a completed run or continue a saved draft."
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Period</TableHead>
              <TableHead>Employees</TableHead>
              <TableHead>Net payroll</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...data.payrolls]
              .sort((a, b) => b.month.localeCompare(a.month))
              .map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{monthLabel(p.month)}</TableCell>
                  <TableCell>{p.rows.length}</TableCell>
                  <TableCell>{money(payrollTotal(p))}</TableCell>
                  <TableCell>
                    <Status value={p.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setMonth(p.month);
                        setSearch("");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      View run
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
        {!data.payrolls.length && <Empty title="No payroll runs yet" />}
      </Panel>
      <p className="muted text-sm">
        This demo generates payroll records and payslips. It does not move funds
        or calculate statutory taxes automatically.
      </p>
      <Modal
        wide
        open={!!reviewed}
        onOpenChange={(v) => !v && setReview(null)}
        title="Review employee pay"
        description="Edit the actual amounts for this payroll run."
      >
        {reviewed && run && (
          <ReviewPay
            key={`${run.id}-${reviewed.employeeId}`}
            row={reviewed}
            run={run}
            close={() => setReview(null)}
          />
        )}
      </Modal>
      <Modal
        open={!!action}
        onOpenChange={(v) => !v && setAction(null)}
        title={
          action === "recalculate"
            ? "Recalculate payroll?"
            : action === "reopen"
              ? "Reopen finalized payroll?"
              : action === "delete"
                ? "Delete draft payroll?"
                : "Finalize payroll?"
        }
        description={description}
      >
        {run && (
          <div className="info-strip">
            <span>
              {monthLabel(run.month)} · {run.rows.length} employees
            </span>
            <strong>{money(payrollTotal(run))}</strong>
          </div>
        )}
        {preview && (
          <div className="info-strip">
            <span>New calculated total · {preview.rows.length} employees</span>
            <strong>{money(payrollTotal(preview))}</strong>
          </div>
        )}
        {action === "finalize" && finalizeNeedsApproval && <RequestedBy />}
        <div className="form-actions">
          <Button variant="outline" onClick={() => setAction(null)}>
            Cancel
          </Button>
          <Button
            variant={action === "delete" ? "destructive" : "default"}
            onClick={apply}
          >
            {action === "recalculate"
              ? "Replace draft amounts"
              : action === "reopen"
                ? "Reopen payroll"
                : action === "delete"
                  ? "Delete draft"
                  : finalizeNeedsApproval
                    ? "Send for approval"
                    : "Finalize payroll"}
          </Button>
        </div>
      </Modal>
    </>
  );
}

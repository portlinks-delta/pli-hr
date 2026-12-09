"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Download,
  Plus,
  Wallet,
  Users,
  CircleCheck,
  LockKeyhole,
  Printer,
  Eye,
  ReceiptText,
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
import {
  PageHeading,
  Panel,
  Metric,
  Status,
  Person,
  Empty,
  Modal,
  SearchInput,
  FilterSelect,
} from "./shared";
import {
  downloadCSV,
  makePayroll,
  money,
  monthLabel,
  netPay,
  payrollTotal,
  prettyDate,
  today,
  type PayRow,
  type Payroll,
} from "@/lib/hr";

function exportPayroll(p: Payroll) {
  downloadCSV(`payroll-${p.month}.csv`, [
    [
      "Employee ID",
      "Name",
      "Department",
      "Basic INR",
      "Allowance INR",
      "Bonus INR",
      "Deductions INR",
      "Net pay INR",
      "Status",
    ],
    ...p.rows.map((r) => [
      r.employeeId,
      r.name,
      r.department,
      r.salary,
      r.allowance,
      r.bonus,
      r.deduction,
      netPay(r),
      p.status,
    ]),
  ]);
}
export function PayrollPage() {
  const { data, update } = useHR();
  const [month, setMonth] = useState(today().slice(0, 7));
  const [confirm, setConfirm] = useState(false);
  const run = data.payrolls.find((p) => p.month === month);
  const [search, setSearch] = useState("");
  const rows =
    run?.rows.filter((r) =>
      `${r.name} ${r.department}`.toLowerCase().includes(search.toLowerCase()),
    ) ?? [];
  function create() {
    if (!month) return toast.error("Choose a payroll month.");
    const p = makePayroll(data, month);
    if (!p.rows.length)
      return toast.error("No eligible active employees for this month.");
    update((d) =>
      d.payrolls.some((p) => p.month === month)
        ? d
        : { ...d, payrolls: [...d.payrolls, p] },
    );
    toast.success("Payroll draft created. Review amounts before finalizing.");
  }
  function setAmount(
    employeeId: string,
    field: "allowance" | "bonus" | "deduction",
    value: number,
  ) {
    if (!Number.isFinite(value) || value < 0) return;
    update((d) => ({
      ...d,
      payrolls: d.payrolls.map((p) =>
        p.month === month && p.status === "Draft"
          ? {
              ...p,
              rows: p.rows.map((r) =>
                r.employeeId === employeeId ? { ...r, [field]: value } : r,
              ),
            }
          : p,
      ),
    }));
  }
  const invalid = run?.rows.some(
    (r) =>
      netPay(r) < 0 ||
      [r.salary, r.allowance, r.bonus, r.deduction].some(
        (n) => !Number.isFinite(n) || n < 0 || !Number.isInteger(n),
      ),
  );
  function finalize() {
    if (!run || run.status !== "Draft" || invalid)
      return toast.error(
        "Resolve invalid payroll amounts first. Use nonnegative whole rupees, with deductions no greater than earnings.",
      );
    update((d) => ({
      ...d,
      payrolls: d.payrolls.map((p) =>
        p.id === run.id && p.status === "Draft"
          ? {
              ...p,
              status: "Finalized",
              finalizedAt: today(),
              company: d.settings.company,
            }
          : p,
      ),
    }));
    setConfirm(false);
    toast.success("Payroll finalized. Payslips are ready.");
  }
  return (
    <>
      <PageHeading
        title="Payroll"
        description="Create monthly payroll, review amounts, and finalize payslips."
      >
        <Link href="/payslips" className="outline-link">
          <ReceiptText size={16} />
          View payslips
        </Link>
      </PageHeading>
      <div className="payroll-month-bar">
        <div>
          <span className="muted">Payroll period</span>
          <Input
            aria-label="Payroll month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </div>
        {run ? (
          <Status value={run.status} />
        ) : (
          <span className="muted">No run created for this month</span>
        )}
        <div className="ml-auto flex gap-2">
          {run ? (
            <>
              <Button variant="outline" onClick={() => exportPayroll(run)}>
                <Download size={16} />
                Export CSV
              </Button>
              {run.status === "Draft" && (
                <Button disabled={invalid} onClick={() => setConfirm(true)}>
                  <CircleCheck size={16} />
                  Finalize payroll
                </Button>
              )}
            </>
          ) : (
            <Button disabled={!month} onClick={create}>
              <Plus size={16} />
              Create payroll draft
            </Button>
          )}
        </div>
      </div>
      <div className="metrics-grid three-metrics">
        <Metric
          label="Net payroll"
          value={money(run ? payrollTotal(run) : 0)}
          detail={month ? monthLabel(month) : "Select a month"}
          icon={<Wallet size={19} />}
        />
        <Metric
          label="Employees in this run"
          value={run?.rows.length ?? 0}
          detail="Employees included in this payroll"
          icon={<Users size={19} />}
          tone="blue"
        />
        <Metric
          label="Total deductions"
          value={money(run?.rows.reduce((s, r) => s + r.deduction, 0) ?? 0)}
          detail="Total deductions for this month"
          icon={<ReceiptText size={19} />}
          tone="peach"
        />
      </div>
      <Panel
        title={month ? `${monthLabel(month)} payroll` : "Payroll details"}
        description={
          run?.status === "Finalized"
            ? "Finalized amounts are locked and payslips are available."
            : "Adjust allowances, bonuses, and deductions before finalizing."
        }
        action={
          run?.status === "Finalized" ? (
            <LockKeyhole size={18} className="text-muted-foreground" />
          ) : undefined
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
            {invalid && (
              <p className="form-error px-6 pb-4" role="alert">
                Use nonnegative whole rupees. Deductions cannot exceed earnings.
              </p>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Basic salary</TableHead>
                  <TableHead>Allowances</TableHead>
                  <TableHead>Bonus</TableHead>
                  <TableHead>Deductions</TableHead>
                  <TableHead className="text-right">Net pay</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow key={r.employeeId}>
                    <TableCell>
                      <Person name={r.name} subtitle={r.department} index={i} />
                    </TableCell>
                    <TableCell>{money(r.salary)}</TableCell>
                    {(["allowance", "bonus", "deduction"] as const).map(
                      (field) => (
                        <TableCell key={field}>
                          {run.status === "Draft" ? (
                            <Input
                              className="salary-input"
                              aria-label={`${r.name} ${field}`}
                              type="number"
                              min="0"
                              step="1"
                              value={r[field]}
                              onChange={(e) =>
                                setAmount(
                                  r.employeeId,
                                  field,
                                  Number(e.target.value),
                                )
                              }
                            />
                          ) : (
                            money(r[field])
                          )}
                        </TableCell>
                      ),
                    )}
                    <TableCell
                      className={`text-right font-semibold ${netPay(r) < 0 ? "payroll-error" : ""}`}
                    >
                      {money(netPay(r))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {!rows.length && <Empty title="No matching employees" />}
            <div className="payroll-total">
              <span>Total net payroll · {run.rows.length} employees</span>
              <strong>{money(payrollTotal(run))}</strong>
            </div>
          </>
        ) : (
          <div className="payroll-empty">
            <span className="big-icon">
              <Wallet size={30} />
            </span>
            <h2>No payroll for this month</h2>
            <p>Create a payroll draft using current employee salaries.</p>
            <Button disabled={!month} onClick={create}>
              <Plus size={16} />
              Create payroll draft
            </Button>
          </div>
        )}
      </Panel>
      <Panel
        title="Previous payroll runs"
        description="Your previous and in-progress payroll runs"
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
                  <TableCell className="font-medium">
                    {monthLabel(p.month)}
                  </TableCell>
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
      </Panel>
      <p className="muted text-sm">
        Demo payroll uses entered salary components. Finalization records a
        payroll run and generates payslips; it does not move funds.
      </p>
      <Modal
        open={confirm}
        onOpenChange={setConfirm}
        title="Finalize payroll?"
        description="This locks the salary breakdown for this month and creates a payslip for every employee in the run."
      >
        <div className="info-strip">
          <span>
            {month && monthLabel(month)} · {run?.rows.length} employees
          </span>
          <strong>{run && money(payrollTotal(run))}</strong>
        </div>
        <p className="muted">
          Finalized payslips keep these amounts even when employee salaries
          change later.
        </p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
          <Button onClick={finalize}>Finalize payroll</Button>
        </div>
      </Modal>
    </>
  );
}

function PayslipDetail({ row, run }: { row: PayRow; run: Payroll }) {
  return (
    <div className="printable-slip">
      <div className="slip-top">
        <div>
          <span className="slip-logo">PLI</span>
          <h2>{run.company}</h2>
        </div>
        <div>
          <span className="eyebrow">PAYSLIP</span>
          <h3>{monthLabel(run.month)}</h3>
        </div>
      </div>
      <div className="slip-person">
        <div>
          <strong>{row.name}</strong>
          <span>
            {row.employeeId} · {row.department}
          </span>
        </div>
        <Status value="Finalized" />
      </div>
      <div className="salary-breakdown">
        <h3>Earnings</h3>
        <div>
          <span>Basic salary</span>
          <strong>{money(row.salary)}</strong>
        </div>
        <div>
          <span>Allowances</span>
          <strong>{money(row.allowance)}</strong>
        </div>
        <div>
          <span>Bonus</span>
          <strong>{money(row.bonus)}</strong>
        </div>
        <div className="salary-subtotal">
          <span>Gross earnings</span>
          <strong>{money(row.salary + row.allowance + row.bonus)}</strong>
        </div>
        <h3>Deductions</h3>
        <div>
          <span>Total deductions</span>
          <strong>{money(row.deduction)}</strong>
        </div>
        <div className="salary-net">
          <span>Net pay</span>
          <strong>{money(netPay(row))}</strong>
        </div>
      </div>
      <p className="slip-footnote">
        All amounts in Indian Rupees (INR). Finalized{" "}
        {run.finalizedAt && prettyDate(run.finalizedAt)}.<br />
        Generated from fictional demo data. No signature required.
      </p>
    </div>
  );
}
export function PayslipsPage() {
  const { data } = useHR();
  const [search, setSearch] = useState("");
  const [month, setMonth] = useState("All months");
  const [selected, setSelected] = useState<{
    row: PayRow;
    run: Payroll;
  } | null>(null);
  const runs = data.payrolls
    .filter((p) => p.status === "Finalized")
    .sort((a, b) => b.month.localeCompare(a.month));
  const slips = runs
    .filter((p) => month === "All months" || p.month === month)
    .flatMap((run) =>
      run.rows
        .filter((r) =>
          `${r.name} ${r.employeeId}`
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
        .map((row) => ({ row, run })),
    );
  return (
    <>
      <PageHeading
        title="Payslips"
        description="View and print payslips for completed payroll."
      >
        <Button
          variant="outline"
          disabled={!slips.length}
          onClick={() =>
            downloadCSV("payslips.csv", [
              [
                "Month",
                "Employee",
                "Employee ID",
                "Basic INR",
                "Allowances INR",
                "Bonus INR",
                "Deductions INR",
                "Net INR",
              ],
              ...slips.map(({ row: r, run }) => [
                run.month,
                r.name,
                r.employeeId,
                r.salary,
                r.allowance,
                r.bonus,
                r.deduction,
                netPay(r),
              ]),
            ])
          }
        >
          <Download size={16} />
          Export payslips
        </Button>
      </PageHeading>
      <Panel
        title="Payslip directory"
        description={`${slips.length} payslips from ${runs.length} finalized payroll runs`}
      >
        <div className="table-toolbar">
          <SearchInput value={search} onChange={setSearch} />
          <FilterSelect
            label="Payslip month"
            value={month}
            onChange={setMonth}
            options={[
              "All months",
              ...runs.map((p) => ({
                value: p.month,
                label: monthLabel(p.month),
              })),
            ]}
          />
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Pay period</TableHead>
              <TableHead>Gross pay</TableHead>
              <TableHead>Deductions</TableHead>
              <TableHead>Net pay</TableHead>
              <TableHead className="text-right">Payslip</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {slips.map(({ row: r, run }, i) => (
              <TableRow key={`${run.id}-${r.employeeId}`}>
                <TableCell>
                  <Person name={r.name} subtitle={r.employeeId} index={i} />
                </TableCell>
                <TableCell>{monthLabel(run.month)}</TableCell>
                <TableCell>{money(r.salary + r.allowance + r.bonus)}</TableCell>
                <TableCell>{money(r.deduction)}</TableCell>
                <TableCell className="font-semibold">
                  {money(netPay(r))}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="outline"
                    onClick={() => setSelected({ row: r, run })}
                  >
                    <Eye size={15} />
                    View payslip
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!slips.length && (
          <Empty
            title="No payslips found"
            description="Finalize a payroll run to generate payslips, or adjust your filters."
          />
        )}
      </Panel>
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
    </>
  );
}

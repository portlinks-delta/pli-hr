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
import { downloadExcel } from "./excel";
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

export { PayrollPage } from "./payroll-workflow";

export function PayslipDetail({ row, run }: { row: PayRow; run: Payroll }) {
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
            {row.employeeCode ?? row.employeeId} · {row.department}
          </span>
        </div>
        <Status value="Finalized" />
      </div>
      {row.scheduledDays !== undefined && (
        <p className="muted text-sm">
          {row.paidDays} paid days / {row.scheduledDays} scheduled working days
          · {row.unpaidDays} unpaid days
        </p>
      )}
      <div className="salary-breakdown">
        <h3>Earnings</h3>
        <div>
          <span>Basic salary</span>
          <strong>{money(row.salary)}</strong>
        </div>
        {row.items ? (
          row.items
            .filter((i) => i.kind === "earning")
            .map((item) => (
              <div key={item.componentId}>
                <span>{item.name}</span>
                <strong>{money(item.amount)}</strong>
              </div>
            ))
        ) : (
          <div>
            <span>Allowances</span>
            <strong>{money(row.allowance)}</strong>
          </div>
        )}
        <div>
          <span>Bonus</span>
          <strong>{money(row.bonus)}</strong>
        </div>
        {(row.overtimePay ?? 0) > 0 && (
          <div>
            <span>Overtime ({row.overtimeHours} hours)</span>
            <strong>{money(row.overtimePay ?? 0)}</strong>
          </div>
        )}
        <div className="salary-subtotal">
          <span>Gross earnings</span>
          <strong>
            {money(
              row.salary + row.allowance + row.bonus + (row.overtimePay ?? 0),
            )}
          </strong>
        </div>
        <h3>Deductions</h3>
        {row.items ? (
          row.items
            .filter((i) => i.kind === "deduction")
            .map((item) => (
              <div key={item.componentId}>
                <span>{item.name}</span>
                <strong>{money(item.amount)}</strong>
              </div>
            ))
        ) : (
          <div>
            <span>Total deductions</span>
            <strong>{money(row.deduction)}</strong>
          </div>
        )}
        <div className="salary-net">
          <span>Net pay</span>
          <strong>{money(netPay(row))}</strong>
        </div>
      </div>
      {!!row.customSnapshot?.length && (
        <dl className="custom-values">
          {row.customSnapshot.map((field) => (
            <div key={field.label}>
              <dt>{field.label}</dt>
              <dd>{field.value}</dd>
            </div>
          ))}
        </dl>
      )}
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
  const extraLabels = [
    ...new Set(
      runs.flatMap((run) =>
        run.rows.flatMap(
          (row) => row.customSnapshot?.map((f) => f.label) ?? [],
        ),
      ),
    ),
  ];
  const slips = runs
    .filter((p) => month === "All months" || p.month === month)
    .flatMap((run) =>
      run.rows
        .filter((r) =>
          `${r.name} ${r.employeeCode ?? r.employeeId}`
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
            downloadExcel("payslips.xlsx", [
              [
                "Month",
                "Employee",
                "Employee ID",
                "Basic INR",
                "Allowances INR",
                "Bonus INR",
                "Overtime INR",
                "Deductions INR",
                "Net INR",
                ...extraLabels.map((label) => `${label} (extra)`),
              ],
              ...slips.map(({ row: r, run }) => [
                run.month,
                r.name,
                r.employeeId,
                r.salary,
                r.allowance,
                r.bonus,
                r.overtimePay ?? 0,
                r.deduction,
                netPay(r),
                ...extraLabels.map(
                  (label) =>
                    r.customSnapshot?.find((f) => f.label === label)?.value ??
                    "",
                ),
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
                  <Person
                    name={r.name}
                    subtitle={r.employeeCode ?? r.employeeId}
                    index={i}
                  />
                </TableCell>
                <TableCell>{monthLabel(run.month)}</TableCell>
                <TableCell>
                  {money(
                    r.salary + r.allowance + r.bonus + (r.overtimePay ?? 0),
                  )}
                </TableCell>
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

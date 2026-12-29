"use client";

import { useState, type FormEvent } from "react";
import { Check, Clock3, Eye, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useHR } from "./provider";
import {
  Empty,
  Field,
  FilterSelect,
  Modal,
  PageHeading,
  Panel,
  MonthPicker,
  Person,
  SearchInput,
  SearchSelect,
  Status,
} from "./shared";
import {
  INTEREST_TYPES,
  LOAN_LIMITS,
  emiDueLabel,
  loanError,
  loanPlan,
  loanSchedule,
  loanSummary,
  money,
  monthLabel,
  prettyDate,
  today,
  type InterestType,
  type Loan,
  type LoanState,
} from "@/lib/hr";

const FILTERS: LoanState[] = ["Active", "Pending", "Closed"];
/** An empty box is missing, not zero. */
export const toNumber = (s: string) => (s.trim() ? Number(s) : NaN);

export function Lines({ rows }: { rows: [string, string][] }) {
  return (
    <div className="salary-breakdown">
      {rows.map(([label, value]) => (
        <div key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

/** Days 29 to 31 fall on the last day of shorter months. */
const EMI_DAYS = Array.from({ length: 31 }, (_, i) => {
  const day = i + 1;
  const suffix =
    day > 10 && day < 14 ? "th" : (["th", "st", "nd", "rd"][day % 10] ?? "th");
  return { value: String(day), label: `${day}${suffix} of every month` };
});

function LoanSchedule({
  rows,
  emiDay,
  showStatus = false,
}: {
  rows: ReturnType<typeof loanSchedule>;
  emiDay?: number;
  showStatus?: boolean;
}) {
  return (
    <section className="loan-schedule" aria-label="Repayment schedule">
      <h3>Repayment schedule</h3>
      <div
        className="loan-schedule-scroll"
        role="group"
        aria-label="EMI list"
        tabIndex={0}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>EMI</TableHead>
              <TableHead>{emiDay ? "Due date" : "Due month"}</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Balance left</TableHead>
              {showStatus && <TableHead>Status</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow key={r.month}>
                <TableCell>{i + 1}</TableCell>
                <TableCell>{emiDueLabel(r.month, emiDay)}</TableCell>
                <TableCell>{money(r.amount)}</TableCell>
                <TableCell>{money(r.balance)}</TableCell>
                {showStatus && (
                  <TableCell>{r.paid ? "Paid" : "Due"}</TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="muted text-sm">
        EMIs are deducted in that month&apos;s payroll. Months already finalized
        without this EMI are skipped.
      </p>
    </section>
  );
}

function LoanForm({ onSaved, close }: { onSaved: () => void; close: () => void }) {
  const { data, update } = useHR();
  const [employeeId, setEmployeeId] = useState("");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [interestType, setInterestType] = useState<InterestType>(
    INTEREST_TYPES[0].value,
  );
  const [annualRate, setAnnualRate] = useState("");
  const [perquisiteRate, setPerquisiteRate] = useState("0");
  const [months, setMonths] = useState("");
  const [startMonth, setStartMonth] = useState(today().slice(0, 7));
  const [emiDay, setEmiDay] = useState("1");
  const [error, setError] = useState("");
  const employees = data.employees
    .filter((e) => e.status === "Active")
    .sort((a, b) => a.name.localeCompare(b.name));
  const terms = {
    name: name.trim(),
    amount: toNumber(amount),
    interestType,
    annualRate: toNumber(annualRate),
    perquisiteRate: toNumber(perquisiteRate),
    months: toNumber(months),
    startMonth,
    emiDay: Number(emiDay),
  };
  // The preview needs only the figures, so it shows before a name is typed.
  const plan = loanError({ ...terms, name: "Preview" }) ? null : loanPlan(terms);

  function save(event: FormEvent) {
    event.preventDefault();
    const employee = employees.find((e) => e.id === employeeId);
    if (!employee) return setError("Choose an employee from the list.");
    const problem = loanError(terms);
    if (problem) return setError(problem);
    // Payroll and its Excel import tell an employee's loans apart by name.
    const sameName = (data.loans ?? []).some(
      (l) =>
        l.employeeId === employee.id &&
        l.name.toLowerCase() === terms.name.toLowerCase() &&
        loanSummary(data, l).state !== "Closed",
    );
    if (sameName)
      return setError(`${employee.name} already has an open loan with this name.`);
    const saved = update((d) => ({
      ...d,
      loans: [
        {
          ...terms,
          id: crypto.randomUUID(),
          employeeId: employee.id,
          status: "Pending",
          createdOn: today(),
        },
        ...(d.loans ?? []),
      ],
    }));
    if (!saved) return;
    toast.success("Loan added to pending loans.");
    onSaved();
  }

  const number = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    max: number,
    step = "1",
  ) => (
    <Field label={label}>
      <Input
        aria-label={label}
        required
        type="number"
        min={step === "1" ? "1" : "0"}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );

  return (
    <form className="form-stack" onSubmit={save}>
      <div className="loan-form">
        <div className="form-stack">
          <Field label="Employee">
            <SearchSelect
              label="Employee"
              placeholder="Search by name or employee number"
              value={employeeId}
              onChange={setEmployeeId}
              options={employees.map((e) => ({
                value: e.id,
                label: `${e.name} (${e.code ?? e.id})`,
              }))}
            />
          </Field>
          <Field label="Loan name">
            <Input
              aria-label="Loan name"
              required
              maxLength={LOAN_LIMITS.name}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          {number("Loan amount (INR)", amount, setAmount, LOAN_LIMITS.amount)}
          <Field label="Interest type">
            <FilterSelect
              label="Interest type"
              value={interestType}
              onChange={(v) => setInterestType(v as InterestType)}
              options={[...INTEREST_TYPES]}
            />
          </Field>
          {number("Annual interest rate (%)", annualRate, setAnnualRate, LOAN_LIMITS.rate, "any")}
          {number("Perquisite rate (%)", perquisiteRate, setPerquisiteRate, LOAN_LIMITS.rate, "any")}
          <p className="muted text-sm">
            The perquisite rate is saved for tax records. Payroll does not use it
            yet.
          </p>
          {number("Number of monthly EMIs", months, setMonths, LOAN_LIMITS.months)}
          <Field label="First EMI month">
            <MonthPicker
              label="First EMI month"
              value={startMonth}
              onChange={setStartMonth}
            />
          </Field>
          <Field label="Monthly EMI date">
            <FilterSelect
              label="Monthly EMI date"
              value={emiDay}
              onChange={setEmiDay}
              options={EMI_DAYS}
            />
          </Field>
          <p className="muted text-sm">
            In shorter months, the EMI is due on the last day.
          </p>
        </div>
        <section className="loan-preview" aria-label="Loan preview">
          <h3>Preview</h3>
          <Lines
            rows={[
              ["Total repayment", plan ? money(plan.total) : "—"],
              ["Monthly EMI", plan ? money(plan.emi) : "—"],
              ["Total interest", plan ? money(plan.interest) : "—"],
            ]}
          />
          <p className="muted text-sm">
            EMIs are rounded up to the next rupee, so the last one can be
            smaller.
          </p>
        </section>
      </div>
      {plan && (
        <LoanSchedule
          rows={loanSchedule(data, { ...terms, id: "", employeeId })}
          emiDay={terms.emiDay}
        />
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <div className="form-actions">
        <Button type="button" variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button type="submit">Add to pending loans</Button>
      </div>
    </form>
  );
}

export function LoanDetails({ loan }: { loan: Loan }) {
  const { data } = useHR();
  const s = loanSummary(data, loan);
  const interest = INTEREST_TYPES.find((t) => t.value === loan.interestType);
  return (
    <>
      <Lines
        rows={[
          ["Loan amount", money(loan.amount)],
          ["Interest", `${loan.annualRate}% a year · ${interest?.label}`],
          ["Total interest", money(s.interest)],
          ["Total repayment", money(s.total)],
          ["Monthly EMI", `${money(s.emi)} × ${loan.months}`],
          ["First EMI month", monthLabel(loan.startMonth)],
          ...(loan.emiDay
            ? [["Monthly EMI date", EMI_DAYS[loan.emiDay - 1].label] as [string, string]]
            : []),
          ["Perquisite rate", `${loan.perquisiteRate}%`],
          ["Added", prettyDate(loan.createdOn)],
          ["Repaid", money(s.repaid)],
          ["Outstanding", money(s.outstanding)],
        ]}
      />
      <LoanSchedule
        rows={loanSchedule(data, loan)}
        emiDay={loan.emiDay}
        showStatus
      />
    </>
  );
}

export function LoansPage() {
  const { data, update } = useHR();
  const [filter, setFilter] = useState<LoanState>("Active");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [view, setView] = useState<Loan | null>(null);
  const [approve, setApprove] = useState<Loan | null>(null);
  const [remove, setRemove] = useState<Loan | null>(null);
  const employee = (id?: string) => data.employees.find((e) => e.id === id);
  const loans = (data.loans ?? []).map((loan) => ({
    loan,
    owner: employee(loan.employeeId),
    summary: loanSummary(data, loan),
  }));
  const count = (state: LoanState) =>
    loans.filter((l) => l.summary.state === state).length;
  const rows = loans.filter(
    ({ loan, owner, summary }) =>
      summary.state === filter &&
      `${owner?.name} ${owner?.code ?? owner?.id} ${loan.name}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );

  return (
    <>
      <PageHeading
        title="Loans"
        description="Give loans to employees and recover them through monthly payroll."
      >
        <Button variant="outline" onClick={() => setFilter("Pending")}>
          <Clock3 size={16} />
          Pending loans ({count("Pending")})
        </Button>
        <Button onClick={() => setAdding(true)}>
          <Plus size={16} />
          Add new loan
        </Button>
      </PageHeading>
      <Panel
        title={`${filter} loans`}
        description="Outstanding includes interest. It goes down when payroll is finalized."
      >
        <div className="table-toolbar">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search loans…"
          />
          <FilterSelect
            label="Loan status"
            value={filter}
            onChange={(v) => setFilter(v as LoanState)}
            options={FILTERS.map((state) => ({
              value: state,
              label: `${state} loans (${count(state)})`,
            }))}
          />
        </div>
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Loan name</TableHead>
                <TableHead>Loan amount</TableHead>
                <TableHead>Outstanding</TableHead>
                <TableHead>EMI</TableHead>
                <TableHead>Remaining EMIs</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ loan, owner, summary }, i) => {
                const label = `${loan.name} for ${owner?.name}`;
                return (
                  <TableRow key={loan.id}>
                    <TableCell>{owner?.code ?? owner?.id}</TableCell>
                    <TableCell>
                      <Person
                        name={owner?.name ?? "Unknown"}
                        subtitle={owner?.department}
                        index={i}
                      />
                    </TableCell>
                    <TableCell>{loan.name}</TableCell>
                    <TableCell>{money(loan.amount)}</TableCell>
                    <TableCell className="font-semibold">
                      {money(summary.outstanding)}
                    </TableCell>
                    <TableCell>{money(summary.emi)}</TableCell>
                    <TableCell>{summary.remaining}</TableCell>
                    <TableCell>
                      <Status value={summary.state} />
                    </TableCell>
                    <TableCell>
                      <div className="row-actions">
                        {summary.state === "Pending" && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Approve ${label}`}
                            onClick={() => setApprove(loan)}
                          >
                            <Check size={15} />
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`View ${label}`}
                          onClick={() => setView(loan)}
                        >
                          <Eye size={15} />
                        </Button>
                        {summary.repaid === 0 && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Remove ${label}`}
                            onClick={() => setRemove(loan)}
                          >
                            <Trash2 size={15} />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <Empty
            title={`No ${filter.toLowerCase()} loans`}
            description={
              search
                ? "Try a different search."
                : "Loans you add wait under Pending until they are approved."
            }
          />
        )}
      </Panel>
      <Modal
        wide
        open={adding}
        onOpenChange={setAdding}
        title="Add new loan"
        description="The loan starts as pending. EMIs are deducted only after it is approved."
      >
        <LoanForm
          close={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setSearch("");
            setFilter("Pending");
          }}
        />
      </Modal>
      <Modal
        open={view !== null}
        onOpenChange={(open) => !open && setView(null)}
        title={view?.name ?? "Loan"}
        description={employee(view?.employeeId)?.name ?? "Loan details"}
      >
        {view && <LoanDetails loan={view} />}
      </Modal>
      <Modal
        open={approve !== null}
        onOpenChange={(open) => !open && setApprove(null)}
        title="Approve loan?"
        description="The EMI will be deducted in payroll from the first EMI month. This does not transfer money to the employee."
      >
        {approve && (
          <Lines
            rows={[
              ["Employee", employee(approve.employeeId)?.name ?? "Unknown"],
              ["Loan", `${approve.name} · ${money(approve.amount)}`],
              ["Monthly EMI", `${money(loanPlan(approve).emi)} × ${approve.months}`],
              ["First EMI month", monthLabel(approve.startMonth)],
              ...(approve.emiDay
                ? [["Monthly EMI date", EMI_DAYS[approve.emiDay - 1].label] as [string, string]]
                : []),
            ]}
          />
        )}
        <div className="form-actions">
          <Button variant="outline" onClick={() => setApprove(null)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (
                approve &&
                update((d) => ({
                  ...d,
                  loans: d.loans?.map((l) =>
                    l.id === approve.id ? { ...l, status: "Approved" } : l,
                  ),
                }))
              ) {
                setApprove(null);
                setFilter("Active");
                toast.success("Loan approved.");
              }
            }}
          >
            Approve loan
          </Button>
        </div>
      </Modal>
      <Modal
        open={remove !== null}
        onOpenChange={(open) => !open && setRemove(null)}
        title="Remove loan?"
        description="This deletes the loan. Loans with repayments cannot be removed."
      >
        <p className="font-medium">{remove?.name}</p>
        <p className="muted text-sm">{employee(remove?.employeeId)?.name}</p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (
                remove &&
                update((d) => ({
                  ...d,
                  loans: d.loans?.filter((l) => l.id !== remove.id),
                }))
              ) {
                setRemove(null);
                toast.success("Loan removed.");
              }
            }}
          >
            Remove loan
          </Button>
        </div>
      </Modal>
    </>
  );
}

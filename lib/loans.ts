import { monthEnd, prettyDate, monthLabel, validMonth, type HRData, type PayItem } from "./domain.ts";

export const INTEREST_TYPES = [
  { value: "flat", label: "Flat" },
  { value: "reducing", label: "Reducing balance" },
] as const;
export type InterestType = (typeof INTEREST_TYPES)[number]["value"];

export type Loan = {
  id: string;
  employeeId: string;
  name: string;
  amount: number;
  interestType: InterestType;
  annualRate: number;
  /** Saved for tax records. Payroll does not use it yet. */
  perquisiteRate: number;
  months: number;
  startMonth: string;
  /** Day of the month the EMI is due. Loans added before this existed have none. */
  emiDay?: number;
  status: "Pending" | "Approved";
  createdOn: string;
};
export type LoanState = "Pending" | "Active" | "Closed";

export const LOAN_LIMITS = { name: 60, amount: 1e8, rate: 100, months: 360 };

/** Total repayment, interest and EMI. The EMI rounds up, so the last one can be smaller. */
export function loanPlan(
  loan: Pick<Loan, "amount" | "interestType" | "annualRate" | "months">,
) {
  const monthlyRate = loan.annualRate / 1200;
  const exact =
    loan.interestType === "flat" || monthlyRate === 0
      ? loan.amount * (1 + monthlyRate * loan.months)
      : (loan.amount * monthlyRate * loan.months) /
        -Math.expm1(-loan.months * Math.log1p(monthlyRate));
  const total = Math.round(exact);
  return {
    total,
    interest: total - loan.amount,
    emi: Math.ceil(total / loan.months),
  };
}

/** Checks one loan's own details. Returns the first problem, or "". */
export function loanError(
  loan: Omit<Loan, "id" | "employeeId" | "status" | "createdOn">,
) {
  const rate = (n: number) =>
    Number.isFinite(n) && n >= 0 && n <= LOAN_LIMITS.rate;
  if (!loan.name.trim() || loan.name.length > LOAN_LIMITS.name)
    return `Enter a loan name of up to ${LOAN_LIMITS.name} characters.`;
  if (
    !Number.isInteger(loan.amount) ||
    loan.amount < 1 ||
    loan.amount > LOAN_LIMITS.amount
  )
    return `Enter a loan amount in whole rupees, up to ${LOAN_LIMITS.amount.toLocaleString("en-IN")}.`;
  if (!INTEREST_TYPES.some((t) => t.value === loan.interestType))
    return "Choose an interest type.";
  if (!rate(loan.annualRate) || !rate(loan.perquisiteRate))
    return `Rates must be between 0 and ${LOAN_LIMITS.rate}%.`;
  if (
    !Number.isInteger(loan.months) ||
    loan.months < 1 ||
    loan.months > LOAN_LIMITS.months
  )
    return `Enter between 1 and ${LOAN_LIMITS.months} monthly instalments.`;
  if (!validMonth(loan.startMonth)) return "Choose the month of the first EMI.";
  if (
    loan.emiDay !== undefined &&
    (!Number.isInteger(loan.emiDay) || loan.emiDay < 1 || loan.emiDay > 31)
  )
    return "Choose a monthly EMI date from 1 to 31.";
  return "";
}

const itemId = (loan: Pick<Loan, "id">) => `loan-${loan.id}`;

/** EMIs already taken, read from finalized payrolls so reopening one undoes it. */
export function loanRepayments(
  data: HRData,
  loan: Pick<Loan, "id" | "employeeId">,
) {
  return data.payrolls
    .filter((p) => p.status === "Finalized")
    .flatMap((p) =>
      p.rows
        .filter((r) => r.employeeId === loan.employeeId)
        .flatMap((r) => r.items ?? [])
        .filter((i) => i.componentId === itemId(loan) && i.amount > 0)
        .map((i) => ({ month: p.month, amount: i.amount })),
    )
    .sort((a, b) => a.month.localeCompare(b.month));
}

export function loanSummary(data: HRData, loan: Loan) {
  const plan = loanPlan(loan);
  const repayments = loanRepayments(data, loan);
  const repaid = repayments.reduce((s, r) => s + r.amount, 0);
  const outstanding = Math.max(0, plan.total - repaid);
  const state: LoanState =
    loan.status === "Pending"
      ? "Pending"
      : outstanding > 0
        ? "Active"
        : "Closed";
  return {
    ...plan,
    repayments,
    repaid,
    outstanding,
    remaining: Math.ceil(outstanding / plan.emi),
    state,
  };
}

/** The EMI's due date in a month. Short months use their last day. */
export function emiDueLabel(month: string, emiDay?: number) {
  if (!emiDay) return monthLabel(month);
  const day = Math.min(emiDay, Number(monthEnd(month).slice(8)));
  return prettyDate(`${month}-${String(day).padStart(2, "0")}`);
}

/**
 * Every EMI, paid and upcoming, with the balance left after it. A finalized
 * month that took no EMI is skipped, because payroll can no longer deduct there.
 */
export function loanSchedule(
  data: HRData,
  loan: Pick<
    Loan,
    | "id"
    | "employeeId"
    | "amount"
    | "interestType"
    | "annualRate"
    | "months"
    | "startMonth"
  >,
) {
  const { total, emi } = loanPlan(loan);
  const paid = new Map(
    loanRepayments(data, loan).map((r) => [r.month, r.amount]),
  );
  const finalized = new Set(
    data.payrolls.filter((p) => p.status === "Finalized").map((p) => p.month),
  );
  let unpaid = total - [...paid.values()].reduce((s, n) => s + n, 0);
  let balance = total;
  let month = loan.startMonth;
  const rows: {
    month: string;
    amount: number;
    balance: number;
    paid: boolean;
  }[] = [];
  while (unpaid > 0 || paid.size > 0) {
    const taken = paid.get(month);
    const amount =
      taken ?? (finalized.has(month) ? 0 : Math.min(emi, Math.max(0, unpaid)));
    if (taken === undefined) unpaid -= amount;
    else paid.delete(month);
    if (amount > 0) {
      balance -= amount;
      rows.push({
        month,
        amount,
        balance: Math.max(0, balance),
        paid: taken !== undefined,
      });
    }
    const [year, number] = month.split("-").map(Number);
    month =
      number === 12
        ? `${year + 1}-01`
        : `${year}-${String(number + 1).padStart(2, "0")}`;
  }
  return rows;
}

/** Loan deductions due in a month: the EMI, or whatever is left if that is less. */
export function loanDeductions(data: HRData, month: string) {
  return (data.loans ?? [])
    .filter((l) => l.status === "Approved" && l.startMonth <= month)
    .map((loan) => {
      const { emi, outstanding } = loanSummary(data, loan);
      return {
        employeeId: loan.employeeId,
        componentId: itemId(loan),
        name: `Loan EMI: ${loan.name}`,
        amount: Math.min(emi, outstanding),
      };
    })
    .filter((d) => d.amount > 0);
}

/** Turns an employee's due loans into pay items, never taking more than the pay available. */
export function loanPayItems(
  due: ReturnType<typeof loanDeductions>,
  available: number,
): PayItem[] {
  let left = Math.max(0, available);
  return due.map(({ componentId, name, amount }) => {
    const taken = Math.min(amount, left);
    left -= taken;
    return {
      componentId,
      name,
      kind: "deduction",
      method: "fixed",
      rate: amount,
      amount: taken,
    };
  });
}

/** Finds a loan deduction that was edited above what the employee still owes. */
export function loanOverpaid(data: HRData, employeeId: string, items: PayItem[]) {
  return (data.loans ?? []).find(
    (loan) =>
      loan.employeeId === employeeId &&
      items.some(
        (i) =>
          i.componentId === itemId(loan) &&
          i.amount > loanSummary(data, loan).outstanding,
      ),
  );
}

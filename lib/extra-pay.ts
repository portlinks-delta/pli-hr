import { documentFileError } from "./documents.ts";
import {
  validDate,
  validMonth,
  type HRData,
  type PayItem,
} from "./domain.ts";

/** Pay outside the regular salary: claims, salary advances and one-off payments. */
export type ExtraPayKind = "reimbursement" | "advance" | "one-time";
export type ExtraPay = {
  id: string;
  employeeId: string;
  kind: ExtraPayKind;
  /** One of EXTRA_PAY_TYPES for this kind. */
  type: string;
  amount: number;
  /** The payroll month that pays it, or the first one that recovers an advance. */
  month: string;
  /** Monthly instalments. Always 1 except for an advance. */
  months: number;
  note: string;
  status: "Pending" | "Approved" | "Rejected";
  rejectReason?: string;
  /** Only on reimbursements. The file is stored under this record's ID. */
  bill?: { date: string; fileName: string; size: number };
  createdOn: string;
};
export type ExtraPayState =
  | "Pending"
  | "Approved"
  | "Active"
  | "Paid"
  | "Recovered"
  | "Rejected";

export const EXTRA_PAY_TYPES: Record<ExtraPayKind, string[]> = {
  reimbursement: [
    "Travel",
    "Food",
    "Phone and internet",
    "Medical",
    "Office supplies",
    "Other",
  ],
  advance: ["Salary advance"],
  "one-time": ["Incentive", "Bonus", "Commission", "Arrears", "Other"],
};
export const EXTRA_PAY_STATES: Record<ExtraPayKind, ExtraPayState[]> = {
  reimbursement: ["Pending", "Approved", "Paid", "Rejected"],
  advance: ["Pending", "Active", "Recovered"],
  "one-time": ["Pending", "Approved", "Paid"],
};
export const EXTRA_PAY_LIMITS = { amount: 1e8, months: 24, note: 150 };

/** Checks one record's own details. Returns the first problem, or "". */
export function extraPayError(
  p: Pick<
    ExtraPay,
    "kind" | "type" | "amount" | "month" | "months" | "note" | "bill"
  >,
) {
  if (!Object.hasOwn(EXTRA_PAY_TYPES, p.kind)) return "Choose a payment kind.";
  if (!EXTRA_PAY_TYPES[p.kind].includes(p.type)) return "Choose a type.";
  if (
    !Number.isInteger(p.amount) ||
    p.amount < 1 ||
    p.amount > EXTRA_PAY_LIMITS.amount
  )
    return `Enter an amount in whole rupees, up to ${EXTRA_PAY_LIMITS.amount.toLocaleString("en-IN")}.`;
  const most = p.kind === "advance" ? EXTRA_PAY_LIMITS.months : 1;
  if (!Number.isInteger(p.months) || p.months < 1 || p.months > most)
    return `Enter between 1 and ${most} monthly instalments.`;
  if (!validMonth(p.month)) return "Choose a payroll month.";
  if (p.note.length > EXTRA_PAY_LIMITS.note)
    return `Keep the note within ${EXTRA_PAY_LIMITS.note} characters.`;
  if (p.kind !== "reimbursement")
    return p.bill ? "Only reimbursements have a bill." : "";
  if (!p.bill) return "Attach the bill.";
  if (!validDate(p.bill.date)) return "Choose the bill date.";
  return documentFileError({ name: p.bill.fileName, size: p.bill.size });
}

const itemId = (p: ExtraPay) => `extra-${p.id}`;

/** What payroll has paid or recovered. Only finalized payrolls count, so reopening one undoes it. */
export function extraPaySummary(data: HRData, p: ExtraPay) {
  const entries = data.payrolls
    .filter((run) => run.status === "Finalized")
    .flatMap((run) =>
      run.rows
        .filter((r) => r.employeeId === p.employeeId)
        .flatMap((r) => r.items ?? [])
        .filter((i) => i.componentId === itemId(p) && i.amount > 0)
        .map((i) => ({ month: run.month, amount: i.amount })),
    )
    .sort((a, b) => a.month.localeCompare(b.month));
  const done = entries.reduce((s, e) => s + e.amount, 0);
  const advance = p.kind === "advance";
  const outstanding = advance ? Math.max(0, p.amount - done) : 0;
  const state: ExtraPayState =
    p.status !== "Approved"
      ? p.status
      : advance
        ? outstanding > 0
          ? "Active"
          : "Recovered"
        : done > 0
          ? "Paid"
          : "Approved";
  return {
    entries,
    done,
    outstanding,
    /** Rounded up, so the last instalment can be smaller. */
    instalment: Math.ceil(p.amount / p.months),
    state,
  };
}

/** Approved records a month's payroll must include. Anything missed earlier carries forward. */
export function extraPayDue(data: HRData, month: string) {
  const names = new Map<string, number>();
  return (data.extraPay ?? [])
    .filter((p) => p.status === "Approved" && p.month <= month)
    .flatMap((p) => {
      const s = extraPaySummary(data, p);
      if (s.state !== "Approved" && s.state !== "Active") return [];
      const base =
        p.kind === "reimbursement"
          ? `Reimbursement: ${p.type}`
          : p.kind === "advance"
            ? `${p.type} recovery`
            : `One-time payment: ${p.type}`;
      // The payroll Excel import tells one employee's items apart by name.
      const key = `${p.employeeId}|${base}`;
      const count = (names.get(key) ?? 0) + 1;
      names.set(key, count);
      return [
        {
          employeeId: p.employeeId,
          componentId: itemId(p),
          name: count > 1 ? `${base} (${count})` : base,
          kind: (p.kind === "advance"
            ? "deduction"
            : "earning") as PayItem["kind"],
          amount:
            p.kind === "advance"
              ? Math.min(s.instalment, s.outstanding)
              : p.amount,
        },
      ];
    });
}

/** Paid in full: attendance does not reduce a claim or a one-time payment. */
export function extraPayEarnings(
  due: ReturnType<typeof extraPayDue>,
): PayItem[] {
  return due
    .filter((d) => d.kind === "earning")
    .map(({ componentId, name, kind, amount }) => ({
      componentId,
      name,
      kind,
      method: "fixed",
      rate: amount,
      amount,
    }));
}

/** Whether a recovery was edited above what the employee still owes. */
export function advanceOverpaid(
  data: HRData,
  employeeId: string,
  items: PayItem[],
) {
  return (data.extraPay ?? []).some(
    (p) =>
      p.kind === "advance" &&
      p.employeeId === employeeId &&
      items.some(
        (i) =>
          i.componentId === itemId(p) &&
          i.amount > extraPaySummary(data, p).outstanding,
      ),
  );
}

/** IDs of every stored file still in use: documents and bills. */
export function storedFileIds(data: HRData) {
  return [
    ...(data.documents ?? []).map((d) => d.id),
    ...(data.extraPay ?? []).filter((p) => p.bill).map((p) => p.id),
  ];
}

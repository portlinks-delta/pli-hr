import type { HRData, SalaryItem, Taxable } from "./domain.ts";

export type SalaryLine = {
  itemId: string;
  method: "percent" | "fixed";
  /** A percentage of CTC, or INR per month. */
  value: number;
};
/** How a CTC is split. The balance line takes fixed amounts and rounding. */
export type SalaryStructure = {
  basicPercent: number;
  lines: SalaryLine[];
  balanceItemId: string;
};
/** A line while it is being edited, before its salary item exists. */
export type StructureRow = {
  itemId?: string;
  name: string;
  method: SalaryLine["method"];
  value: number;
  taxable: Taxable;
  /** Added by HR, so it can be renamed or removed. */
  custom?: boolean;
};
export const TAXABLE: Taxable[] = ["Yes", "No", "Partially"];
export const BALANCE_NAME = "Special Allowance";
export const DEFAULT_ROWS: StructureRow[] = [
  { name: "DA", method: "percent", value: 0, taxable: "Yes" },
  { name: "HRA", method: "percent", value: 25, taxable: "Partially" },
  { name: BALANCE_NAME, method: "percent", value: 15, taxable: "Yes" },
  { name: "LTA", method: "percent", value: 10, taxable: "Yes" },
];
const key = (name: string) => name.trim().toLowerCase();

/** The saved structure as editable rows, or the defaults. */
export function structureRows(data: HRData): StructureRow[] {
  const saved = data.config.salaryStructure;
  if (!saved) return structuredClone(DEFAULT_ROWS);
  const rows = saved.lines.flatMap((line): StructureRow[] => {
    const item = data.config.payroll.items.find((i) => i.id === line.itemId);
    return item
      ? [
          {
            ...line,
            name: item.name,
            taxable: item.taxable ?? "Yes",
            custom: !DEFAULT_ROWS.some((d) => key(d.name) === key(item.name)),
          },
        ]
      : [];
  });
  // A standard line whose salary item was deleted comes back at zero.
  const missing = DEFAULT_ROWS.filter(
    (d) => !rows.some((r) => key(r.name) === key(d.name)),
  ).map((d) => ({ ...d, value: 0 }));
  return [...rows, ...missing];
}

export function percentTotal(basicPercent: number, rows: StructureRow[]) {
  const sum = rows
    .filter((r) => r.method === "percent")
    .reduce((s, r) => s + r.value, basicPercent);
  return Math.round(sum * 100) / 100;
}

/** The first problem with a structure, or "". */
export function structureError(
  data: HRData,
  basicPercent: number,
  rows: StructureRow[],
) {
  if (!(basicPercent > 0 && basicPercent <= 100))
    return "Basic salary must be more than 0% and at most 100%.";
  const names = rows.map((r) => key(r.name));
  if (names.some((n) => !n)) return "Enter a name for every salary component.";
  if (names.includes("basic salary") || new Set(names).size !== names.length)
    return "Each salary component needs a different name.";
  if (rows.some((r) => !Number.isFinite(r.value) || r.value < 0 || r.value > 1e10))
    return "Enter amounts of zero or more.";
  if (rows.find((r) => key(r.name) === key(BALANCE_NAME))?.method !== "percent")
    return `${BALANCE_NAME} must be a percentage.`;
  const deduction = data.config.payroll.items.find(
    (i) => i.kind === "deduction" && names.includes(key(i.name)),
  );
  if (deduction)
    return `"${deduction.name}" is already a deduction. Use a different name.`;
  const total = percentTotal(basicPercent, rows);
  if (total > 100) return `The percentages add up to ${total}%. Reduce them to 100%.`;
  if (total < 100 && !rows.some((r) => r.method === "fixed" && r.value > 0))
    return `The percentages add up to ${total}%. They must add up to 100%.`;
  return "";
}

/** Saves the structure, creating salary items that do not exist yet. */
export function saveStructure(
  data: HRData,
  basicPercent: number,
  rows: StructureRow[],
): HRData {
  const problem = structureError(data, basicPercent, rows);
  if (problem) throw new Error(problem);
  const items = [...data.config.payroll.items];
  let balanceItemId = "";
  const lines = rows.map((row): SalaryLine => {
    let at = items.findIndex((i) => i.id === row.itemId);
    if (at < 0) at = items.findIndex((i) => key(i.name) === key(row.name));
    const item: SalaryItem =
      at >= 0
        ? { ...items[at], name: row.name.trim(), taxable: row.taxable }
        : {
            id: crypto.randomUUID(),
            name: row.name.trim(),
            kind: "earning",
            method: "fixed",
            value: 0,
            active: true,
            taxable: row.taxable,
            fromCtc: true,
          };
    if (at >= 0) items[at] = item;
    else items.push(item);
    if (key(row.name) === key(BALANCE_NAME)) balanceItemId = item.id;
    return { itemId: item.id, method: row.method, value: row.value };
  });
  return {
    ...data,
    config: {
      ...data.config,
      payroll: { ...data.config.payroll, items },
      salaryStructure: { basicPercent, lines, balanceItemId },
    },
  };
}

/**
 * Splits an annual CTC into a monthly basic salary and salary item values.
 * Earnings outside the structure are removed, so the total matches the CTC.
 */
export function fillFromCtc(
  data: HRData,
  ctc: number,
  current: Record<string, number> = {},
): { salary: number; componentValues: Record<string, number> } {
  const structure = data.config.salaryStructure;
  if (!structure) throw new Error("Save a CTC structure in Payroll settings first.");
  if (!Number.isFinite(ctc) || ctc <= 0 || ctc > 1e10)
    throw new Error("Enter an annual CTC greater than zero.");
  const items = data.config.payroll.items;
  const usable = structure.lines.every((l) =>
    items.some((i) => i.id === l.itemId && i.active && i.kind === "earning"),
  );
  if (!usable)
    throw new Error(
      "A salary item in the CTC structure is inactive or missing. Check Payroll settings.",
    );
  const month = Math.round(ctc / 12);
  const salary = Math.round((month * structure.basicPercent) / 100);
  if (!salary) throw new Error("This CTC is too small to split.");
  const amounts = new Map(
    structure.lines
      .filter((l) => l.itemId !== structure.balanceItemId)
      .map((l) => [
        l.itemId,
        Math.round(l.method === "percent" ? (month * l.value) / 100 : l.value),
      ]),
  );
  const balance =
    month - salary - [...amounts.values()].reduce((s, n) => s + n, 0);
  if (balance < 0)
    throw new Error("The fixed amounts are more than this CTC allows.");
  amounts.set(structure.balanceItemId, balance);
  const componentValues = Object.fromEntries(
    Object.entries(current).filter(
      ([id]) => items.find((i) => i.id === id)?.kind === "deduction",
    ),
  );
  for (const [id, amount] of amounts) {
    if (!amount) continue;
    const percent = items.find((i) => i.id === id)!.method === "percent";
    componentValues[id] = percent ? (amount / salary) * 100 : amount;
  }
  return { salary, componentValues };
}

export function isSalaryStructure(value: unknown): value is SalaryStructure {
  if (!value || typeof value !== "object") return false;
  const s = value as SalaryStructure;
  const number = (n: unknown) =>
    typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1e10;
  return (
    number(s.basicPercent) &&
    s.basicPercent <= 100 &&
    typeof s.balanceItemId === "string" &&
    Array.isArray(s.lines) &&
    s.lines.every(
      (l) =>
        !!l &&
        typeof l.itemId === "string" &&
        ["percent", "fixed"].includes(l.method) &&
        number(l.value),
    )
  );
}

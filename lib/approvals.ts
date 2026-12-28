import {
  customSnapshot,
  employeeError,
  hashText,
  netPay,
  normalizeNames,
  payrollIssues,
  today,
  validDate,
  validMonth,
  type Employee,
  type HRData,
  type PayRow,
  type Payroll,
} from "./domain.ts";

export const WORKFLOW_KINDS = [
  { key: "edit-payroll", label: "Edit Payroll" },
  { key: "finalize-payroll", label: "Finalize Payroll" },
  { key: "salary-revision", label: "Salary Revision" },
] as const;
export type WorkflowKind = (typeof WORKFLOW_KINDS)[number]["key"];
export type ApprovalLevel = { approverIds: string[]; min: number };
export type Workflows = Partial<Record<WorkflowKind, ApprovalLevel[]>>;

/** The parts of an employee that decide their pay. */
export type Pay = Pick<
  Employee,
  "salary" | "allowance" | "deduction" | "componentValues" | "ctc"
>;
type Change<T> = { employeeId: string; name: string; before: T; after: T };
export type ApprovalDecision = {
  level: number;
  employeeId: string;
  name: string;
  approve: boolean;
  on: string;
  note: string;
};
export type ApprovalRequest = {
  id: string;
  initiatedBy: string;
  initiatorName: string;
  createdOn: string;
  /** Copied when the request starts, so later setup changes do not affect it. */
  levels: ApprovalLevel[];
  decisions: ApprovalDecision[];
  state: "Pending" | "Approved" | "Rejected" | "Withdrawn";
} & (
  | {
      kind: "edit-payroll";
      payrollId: string;
      month: string;
      changes: Change<PayRow>[];
    }
  | {
      kind: "finalize-payroll";
      payrollId: string;
      month: string;
      runKey: string;
      total: number;
    }
  | { kind: "salary-revision"; changes: Change<Pay>[] }
);
type NewRequest = ApprovalRequest extends infer R
  ? R extends ApprovalRequest
    ? Omit<
        R,
        | "id"
        | "initiatedBy"
        | "initiatorName"
        | "createdOn"
        | "levels"
        | "decisions"
        | "state"
      >
    : never
  : never;

export const workflowLabel = (kind: WorkflowKind) =>
  WORKFLOW_KINDS.find((k) => k.key === kind)!.label;
export const workflowFor = (data: HRData, kind: WorkflowKind) =>
  data.config.workflows?.[kind];
export const hasWorkflows = (data: HRData) =>
  WORKFLOW_KINDS.some((k) => workflowFor(data, k.key));
const pending = (data: HRData) =>
  (data.approvals ?? []).filter((r) => r.state === "Pending");
const isActive = (data: HRData, id: string) =>
  data.employees.some((e) => e.id === id && e.status === "Active");

/** The level now waiting. Equals levels.length when every level is approved. */
export function currentLevel(request: ApprovalRequest) {
  const at = request.levels.findIndex(
    (level, i) =>
      request.decisions.filter((d) => d.level === i && d.approve).length <
      level.min,
  );
  return at < 0 ? request.levels.length : at;
}
export function canDecide(request: ApprovalRequest, employeeId: string) {
  const level = currentLevel(request);
  return (
    request.state === "Pending" &&
    !!request.levels[level]?.approverIds.includes(employeeId) &&
    !request.decisions.some(
      (d) => d.level === level && d.employeeId === employeeId,
    )
  );
}

export function workflowError(data: HRData, levels: ApprovalLevel[]) {
  if (!levels.length) return "Add at least one level.";
  for (const [i, level] of levels.entries()) {
    const active = level.approverIds.filter((id) => isActive(data, id)).length;
    if (!active) return `Level ${i + 1}: add an active approver.`;
    if (!Number.isInteger(level.min) || level.min < 1 || level.min > active)
      return `Level ${i + 1}: choose between 1 and ${active} minimum approvers.`;
  }
  return "";
}

/** Why an employee cannot leave while approvals depend on them, or "". */
export function approverBlock(data: HRData, employeeId: string) {
  const stuck = (level: ApprovalLevel, done: string[] = []) =>
    level.approverIds.includes(employeeId) &&
    !done.includes(employeeId) &&
    level.approverIds.filter(
      (id) => id !== employeeId && (done.includes(id) || isActive(data, id)),
    ).length < level.min;
  for (const { key, label } of WORKFLOW_KINDS)
    if (workflowFor(data, key)?.some((level) => stuck(level)))
      return `This employee is needed to approve ${label}. Choose another approver in Settings > Approvals first.`;
  const waiting = pending(data).find((r) =>
    r.levels.some(
      (level, i) =>
        i >= currentLevel(r) &&
        stuck(
          level,
          r.decisions.filter((d) => d.level === i).map((d) => d.employeeId),
        ),
    ),
  );
  return waiting
    ? `A ${workflowLabel(waiting.kind)} request is waiting for this employee. Decide or withdraw it first.`
    : "";
}

/** Drops an employee being deleted from workflows and open requests. */
export function removeFromApprovals(data: HRData, id: string): HRData {
  const without = (levels: ApprovalLevel[]) =>
    levels.map((l) => ({
      ...l,
      approverIds: l.approverIds.filter((a) => a !== id),
    }));
  const { workflows } = data.config;
  return {
    ...data,
    ...(workflows && {
      config: {
        ...data.config,
        workflows: Object.fromEntries(
          Object.entries(workflows).map(([k, levels]) => [k, without(levels)]),
        ),
      },
    }),
    ...(data.approvals && {
      approvals: data.approvals.flatMap((r): ApprovalRequest[] => {
        if (r.state !== "Pending") return [r];
        if (r.initiatedBy === id) return [];
        // Keep someone who already approved, so their approval still counts.
        const decided = r.decisions.some((d) => d.employeeId === id);
        const levels = decided ? r.levels : without(r.levels);
        if (r.kind === "finalize-payroll") return [{ ...r, levels }];
        const changes = r.changes.filter((c) => c.employeeId !== id);
        return changes.length
          ? [{ ...r, levels, changes } as ApprovalRequest]
          : [];
      }),
    }),
  };
}

function addRequest(data: HRData, request: NewRequest, actorId: string): HRData {
  const levels = workflowFor(data, request.kind);
  if (!levels) throw new Error("This approval workflow is no longer set up.");
  const problem = workflowError(data, levels);
  if (problem) throw new Error(`${workflowLabel(request.kind)} approvals: ${problem}`);
  const actor = data.employees.find((e) => e.id === actorId);
  if (!actor || actor.status !== "Active")
    throw new Error("Choose who is making this request.");
  return {
    ...data,
    approvals: [
      {
        ...request,
        id: crypto.randomUUID(),
        initiatedBy: actor.id,
        initiatorName: actor.name,
        createdOn: today(),
        levels: structuredClone(levels),
        decisions: [],
        state: "Pending",
      } as ApprovalRequest,
      ...(data.approvals ?? []),
    ],
  };
}

const payOf = (e: Employee): Pay => ({
  salary: e.salary,
  allowance: e.allowance,
  deduction: e.deduction,
  componentValues: e.componentValues ?? {},
  ...(e.ctc !== undefined && { ctc: e.ctc }),
});
const payKey = (p: Pay) =>
  JSON.stringify([
    p.salary,
    p.ctc ?? null,
    Object.entries(p.componentValues ?? {}).sort(([a], [b]) =>
      a < b ? -1 : 1,
    ),
  ]);

/**
 * Holds back pay changes to existing employees when Salary Revision needs
 * approval. Everything else in `after` is kept.
 */
export function gateSalaryChanges(
  before: HRData,
  after: HRData,
  actorId: string,
): HRData {
  if (!workflowFor(before, "salary-revision")) return after;
  const changes: Change<Pay>[] = [];
  const names = normalizeNames(after);
  const employees = after.employees.map((e, i) => {
    const old = before.employees.find((o) => o.id === e.id);
    if (!old || payKey(payOf(old)) === payKey(payOf(e))) return e;
    changes.push({
      employeeId: e.id,
      name: e.name,
      before: payOf(old),
      after: payOf(names.employees[i]),
    });
    const { ctc: _ctc, ...rest } = e;
    return { ...rest, ...payOf(old) };
  });
  if (!changes.length) return after;
  const waiting = changes.find((c) =>
    pending(before).some(
      (r) =>
        r.kind === "salary-revision" &&
        r.changes.some((x) => x.employeeId === c.employeeId),
    ),
  );
  if (waiting)
    throw new Error(
      `A salary revision for ${waiting.name} is already waiting for approval.`,
    );
  return addRequest(
    { ...after, employees },
    { kind: "salary-revision", changes },
    actorId,
  );
}

const rowKey = (r?: PayRow) => JSON.stringify(r);
const runKey = (run: Payroll) =>
  hashText(JSON.stringify([run.sourceKey, run.rows]));

/** Holds back edited payroll rows when Edit Payroll needs approval. */
export function gatePayrollEdits(
  before: HRData,
  after: HRData,
  payrollId: string,
  actorId: string,
): HRData {
  const run = before.payrolls.find((p) => p.id === payrollId);
  if (run && pendingFinalize(before, payrollId))
    throw new Error(
      "This payroll is waiting for final approval. Withdraw that request before editing.",
    );
  if (!run || !workflowFor(before, "edit-payroll")) return after;
  const changes = after.payrolls
    .find((p) => p.id === payrollId)!
    .rows.flatMap((row): Change<PayRow>[] => {
      const old = run.rows.find((r) => r.employeeId === row.employeeId);
      return !old || rowKey(old) === rowKey(row)
        ? []
        : [{ employeeId: row.employeeId, name: row.name, before: old, after: row }];
    });
  if (!changes.length) return after;
  const waiting = changes.find((c) =>
    pendingEdits(before, payrollId).some((r) =>
      r.changes.some((x) => x.employeeId === c.employeeId),
    ),
  );
  if (waiting)
    throw new Error(
      `A payroll edit for ${waiting.name} is already waiting for approval.`,
    );
  return addRequest(
    { ...after, payrolls: before.payrolls },
    { kind: "edit-payroll", payrollId, month: run.month, changes },
    actorId,
  );
}

export function pendingEdits(data: HRData, payrollId: string) {
  return pending(data).filter(
    (r): r is Extract<ApprovalRequest, { kind: "edit-payroll" }> =>
      r.kind === "edit-payroll" && r.payrollId === payrollId,
  );
}
export function pendingFinalize(data: HRData, payrollId: string) {
  return pending(data).find(
    (r) => r.kind === "finalize-payroll" && r.payrollId === payrollId,
  );
}
/** Drops open requests for a payroll that is being deleted. */
export function dropPayrollRequests(data: HRData, payrollId: string): HRData {
  return data.approvals
    ? {
        ...data,
        approvals: data.approvals.filter(
          (r) =>
            r.state !== "Pending" ||
            r.kind === "salary-revision" ||
            r.payrollId !== payrollId,
        ),
      }
    : data;
}

function readyToFinalize(data: HRData, payrollId: string) {
  const run = data.payrolls.find((p) => p.id === payrollId);
  if (!run) throw new Error("This payroll run no longer exists.");
  if (run.status !== "Draft")
    throw new Error("Reopen this payroll before changing it.");
  const [issue] = payrollIssues(data, run);
  if (issue) throw new Error(issue);
  if (pendingEdits(data, payrollId).length)
    throw new Error("Payroll edits are waiting for approval. Decide or withdraw them first.");
  return run;
}
export function finalizePayroll(data: HRData, payrollId: string): HRData {
  readyToFinalize(data, payrollId);
  return {
    ...data,
    payrolls: data.payrolls.map((p) =>
      p.id === payrollId
        ? {
            ...p,
            status: "Finalized",
            finalizedAt: today(),
            company: data.settings.company,
            reopened: false,
            rows: p.rows.map((r) => ({
              ...r,
              customSnapshot: customSnapshot(data, "payroll", r.customValues),
            })),
          }
        : p,
    ),
  };
}
/** Finalizes now, or asks for approval when that workflow is set up. */
export function requestFinalize(
  data: HRData,
  payrollId: string,
  actorId: string,
): HRData {
  if (pendingFinalize(data, payrollId))
    throw new Error("This payroll is already waiting for approval.");
  if (!workflowFor(data, "finalize-payroll"))
    return finalizePayroll(data, payrollId);
  const run = readyToFinalize(data, payrollId);
  return addRequest(
    data,
    {
      kind: "finalize-payroll",
      payrollId,
      month: run.month,
      runKey: runKey(run),
      total: run.rows.reduce((s, r) => s + netPay(r), 0),
    },
    actorId,
  );
}

const CHANGED =
  "changed after this request was made. Reject or withdraw it, then send a new one.";

/** Makes the requested change, after checking the latest data. */
function applyRequest(data: HRData, request: ApprovalRequest): HRData {
  if (request.kind === "salary-revision") {
    let next = data;
    for (const change of request.changes) {
      const e = next.employees.find((x) => x.id === change.employeeId);
      if (!e || payKey(payOf(e)) !== payKey(change.before))
        throw new Error(`The salary of ${change.name} ${CHANGED}`);
      const { ctc: _ctc, ...rest } = e;
      const updated: Employee = { ...rest, ...change.after };
      const known = Object.keys(updated.componentValues ?? {}).every((id) =>
        data.config.payroll.items.some((i) => i.id === id),
      );
      const problem = known
        ? employeeError(next, updated)
        : "A salary item in this request no longer exists.";
      if (problem) throw new Error(`${change.name}: ${problem}`);
      next = {
        ...next,
        employees: next.employees.map((x) => (x === e ? updated : x)),
      };
    }
    return next;
  }
  const run = data.payrolls.find((p) => p.id === request.payrollId);
  if (!run || run.status !== "Draft")
    throw new Error("This payroll is no longer a draft. Reject or withdraw the request.");
  if (request.kind === "finalize-payroll") {
    if (runKey(run) !== request.runKey) throw new Error(`This payroll ${CHANGED}`);
    return finalizePayroll(data, run.id);
  }
  const rows = run.rows.map((row) => {
    const change = request.changes.find((c) => c.employeeId === row.employeeId);
    if (!change) return row;
    if (rowKey(row) !== rowKey(change.before))
      throw new Error(`The pay of ${change.name} ${CHANGED}`);
    return change.after;
  });
  if (request.changes.some((c) => !rows.includes(c.after)))
    throw new Error("An employee in this request is no longer in the payroll.");
  return {
    ...data,
    payrolls: data.payrolls.map((p) => (p === run ? { ...p, rows } : p)),
  };
}

export function decideRequest(
  data: HRData,
  id: string,
  employeeId: string,
  approve: boolean,
  note = "",
): HRData {
  const request = pending(data).find((r) => r.id === id);
  if (!request) throw new Error("This request is no longer pending.");
  const approver = data.employees.find((e) => e.id === employeeId);
  if (approver?.status !== "Active" || !canDecide(request, employeeId))
    throw new Error("This request is not waiting for this approver.");
  const decided: ApprovalRequest = {
    ...request,
    decisions: [
      ...request.decisions,
      {
        level: currentLevel(request),
        employeeId,
        name: approver.name,
        approve,
        on: today(),
        note: note.trim(),
      },
    ],
  };
  const done = approve && currentLevel(decided) === decided.levels.length;
  decided.state = !approve ? "Rejected" : done ? "Approved" : "Pending";
  const next = done ? applyRequest(data, request) : data;
  return {
    ...next,
    approvals: next.approvals!.map((r) => (r.id === id ? decided : r)),
  };
}

export function withdrawRequest(
  data: HRData,
  id: string,
  employeeId: string,
): HRData {
  if (!pending(data).some((r) => r.id === id && r.initiatedBy === employeeId))
    throw new Error("Only the person who sent a pending request can withdraw it.");
  return {
    ...data,
    approvals: data.approvals!.map((r) =>
      r.id === id ? { ...r, state: "Withdrawn" } : r,
    ),
  };
}

const text = (v: unknown): v is string => typeof v === "string";
const amount = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1e10;
export function isLevels(value: unknown): value is ApprovalLevel[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (l) =>
        !!l &&
        Array.isArray(l.approverIds) &&
        l.approverIds.every(text) &&
        new Set(l.approverIds).size === l.approverIds.length &&
        Number.isInteger(l.min) &&
        l.min >= 1,
    )
  );
}
export function isWorkflows(value: unknown): value is Workflows {
  return (
    !!value &&
    typeof value === "object" &&
    Object.entries(value).every(
      ([k, levels]) =>
        WORKFLOW_KINDS.some((w) => w.key === k) && isLevels(levels),
    )
  );
}
export function isApprovalRequest(value: unknown): value is ApprovalRequest {
  if (!value || typeof value !== "object") return false;
  const r = value as ApprovalRequest;
  const payroll = (p: { payrollId: string; month: string }) =>
    text(p.payrollId) && text(p.month) && validMonth(p.month);
  const changes = (
    list: { employeeId: string; name: string; before: unknown; after: unknown }[],
  ) =>
    Array.isArray(list) &&
    list.length > 0 &&
    list.every(
      (c) =>
        !!c &&
        text(c.employeeId) &&
        text(c.name) &&
        [c.before, c.after].every((v) => {
          const pay = v as Pay | PayRow | undefined;
          return (
            !!pay && [pay.salary, pay.allowance, pay.deduction].every(amount)
          );
        }),
    );
  return (
    text(r.id) &&
    !!r.id &&
    text(r.initiatedBy) &&
    text(r.initiatorName) &&
    validDate(r.createdOn) &&
    isLevels(r.levels) &&
    ["Pending", "Approved", "Rejected", "Withdrawn"].includes(r.state) &&
    Array.isArray(r.decisions) &&
    r.decisions.every(
      (d) =>
        !!d &&
        Number.isInteger(d.level) &&
        text(d.employeeId) &&
        text(d.name) &&
        typeof d.approve === "boolean" &&
        validDate(d.on) &&
        text(d.note),
    ) &&
    (r.kind === "salary-revision"
      ? changes(r.changes)
      : r.kind === "edit-payroll"
        ? payroll(r) &&
          changes(r.changes) &&
          r.changes.every((c) => amount(c.before.bonus) && amount(c.after.bonus))
        : r.kind === "finalize-payroll" &&
          payroll(r) &&
          text(r.runKey) &&
          amount(r.total))
  );
}

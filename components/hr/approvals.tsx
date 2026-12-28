"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Eye, Plus, Settings2, Trash2, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useHR } from "./provider";
import { ActorPicker, useActor } from "./preview";
import {
  Empty,
  Field,
  FilterSelect,
  Modal,
  PageHeading,
  PageTabs,
  Panel,
  Person,
  SearchSelect,
  Status,
} from "./shared";
import {
  asDate,
  canDecide,
  currentLevel,
  dateKey,
  decideRequest,
  hasWorkflows,
  money,
  monthLabel,
  netPay,
  prettyDate,
  today,
  WORKFLOW_KINDS,
  withdrawRequest,
  workflowError,
  workflowFor,
  workflowLabel,
  type ApprovalLevel,
  type ApprovalRequest,
  type HRData,
  type Pay,
  type PayRow,
  type WorkflowKind,
} from "@/lib/hr";

const SETUP = "/settings?tab=approvals";

function summary(r: ApprovalRequest) {
  if (r.kind === "finalize-payroll")
    return `${monthLabel(r.month)} · ${money(r.total)}`;
  const people =
    r.changes.length === 1 ? r.changes[0].name : `${r.changes.length} employees`;
  return r.kind === "edit-payroll" ? `${monthLabel(r.month)} · ${people}` : people;
}
function progress(r: ApprovalRequest) {
  if (r.state !== "Pending") return "—";
  const at = currentLevel(r);
  const done = r.decisions.filter((d) => d.level === at).length;
  return `Level ${at + 1} of ${r.levels.length} · ${done}/${r.levels[at].min} approved`;
}

type Line = [label: string, before: string, after: string];
/** Only the amounts that differ. */
function differences(lines: Line[]) {
  return lines.filter(([, before, after]) => before !== after);
}
function rowLines(before: PayRow, after: PayRow): Line[] {
  const items = [...(before.items ?? []), ...(after.items ?? [])];
  const amount = (row: PayRow, id: string) =>
    money(row.items?.find((i) => i.componentId === id)?.amount ?? 0);
  const lines = differences([
    ["Earned basic", money(before.salary), money(after.salary)],
    ...[...new Map(items.map((i) => [i.componentId, i.name]))].map(
      ([id, name]): Line => [name, amount(before, id), amount(after, id)],
    ),
    ["Bonus", money(before.bonus), money(after.bonus)],
    ["Overtime hours", `${before.overtimeHours ?? 0}`, `${after.overtimeHours ?? 0}`],
    ["Net pay", money(netPay(before)), money(netPay(after))],
  ]);
  return lines.length ? lines : [["Other details", "—", "Changed"]];
}
function payLines(data: HRData, before: Pay, after: Pay): Line[] {
  const ids = Object.keys({ ...before.componentValues, ...after.componentValues });
  const value = (pay: Pay, id: string) => {
    const n = pay.componentValues?.[id];
    if (n === undefined) return "—";
    return data.config.payroll.items.find((i) => i.id === id)?.method === "percent"
      ? `${Math.round(n * 100) / 100}%`
      : money(n);
  };
  const net = (p: Pay) => money(p.salary + p.allowance - p.deduction);
  const ctc = (p: Pay) => (p.ctc === undefined ? "—" : money(p.ctc));
  return differences([
    ["Annual CTC", ctc(before), ctc(after)],
    ["Basic salary", money(before.salary), money(after.salary)],
    ...ids.map(
      (id): Line => [
        data.config.payroll.items.find((i) => i.id === id)?.name ?? "Deleted item",
        value(before, id),
        value(after, id),
      ],
    ),
    ["Monthly net pay", net(before), net(after)],
  ]);
}

function RequestDetails({
  request,
  actorId,
  close,
}: {
  request: ApprovalRequest;
  actorId: string;
  close: () => void;
}) {
  const { data, update } = useHR();
  const [note, setNote] = useState("");
  const deciding = canDecide(request, actorId);
  const mine = request.state === "Pending" && request.initiatedBy === actorId;
  const name = (id: string) =>
    data.employees.find((e) => e.id === id)?.name ??
    request.decisions.find((d) => d.employeeId === id)?.name ??
    "Former employee";
  function decide(approve: boolean) {
    if (update((d) => decideRequest(d, request.id, actorId, approve, note))) {
      toast.success(approve ? "Request approved." : "Request rejected.");
      close();
    }
  }
  return (
    <div className="form-stack">
      <div className="info-strip">
        <span>
          {request.initiatorName} · {prettyDate(request.createdOn)}
        </span>
        <Status value={request.state} />
      </div>
      {request.kind === "finalize-payroll" ? (
        <div className="salary-breakdown">
          <div>
            <span>Payroll month</span>
            <strong>{monthLabel(request.month)}</strong>
          </div>
          <div>
            <span>Total net payroll</span>
            <strong>{money(request.total)}</strong>
          </div>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Now</TableHead>
              <TableHead>Requested</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(request.kind === "edit-payroll"
              ? request.changes.map((c) => ({
                  ...c,
                  lines: rowLines(c.before, c.after),
                }))
              : request.changes.map((c) => ({
                  ...c,
                  lines: payLines(data, c.before, c.after),
                }))
            ).flatMap((c) =>
              c.lines.map(([label, before, after], i) => (
                <TableRow key={`${c.employeeId}-${i}`}>
                  <TableCell>{i === 0 ? c.name : ""}</TableCell>
                  <TableCell>{label}</TableCell>
                  <TableCell>{before}</TableCell>
                  <TableCell className="font-semibold">{after}</TableCell>
                </TableRow>
              )),
            )}
          </TableBody>
        </Table>
      )}
      <div className="salary-breakdown">
        <h3>Approvals</h3>
        {request.levels.map((level, i) => (
          <div key={i}>
            <span>
              Level {i + 1} · {level.min} of{" "}
              {level.approverIds.map(name).join(", ")}
            </span>
            <strong>
              {request.decisions
                .filter((d) => d.level === i)
                .map(
                  (d) =>
                    `${d.name} ${d.approve ? "approved" : "rejected"} on ${prettyDate(d.on)}${d.note ? `: ${d.note}` : ""}`,
                )
                .join("; ") || "Waiting"}
            </strong>
          </div>
        ))}
      </div>
      {deciding && (
        <Field label="Note (optional)">
          <Textarea
            aria-label="Approval note"
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      )}
      <div className="form-actions">
        {mine && (
          <Button
            variant="outline"
            onClick={() => {
              if (update((d) => withdrawRequest(d, request.id, actorId))) {
                toast.success("Request withdrawn.");
                close();
              }
            }}
          >
            <Undo2 size={16} />
            Withdraw
          </Button>
        )}
        {deciding ? (
          <>
            <Button variant="outline" onClick={() => decide(false)}>
              <X size={16} />
              Reject
            </Button>
            <Button onClick={() => decide(true)}>
              <Check size={16} />
              Approve
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={close}>
            Close
          </Button>
        )}
      </div>
    </div>
  );
}

const PERIODS = [
  { value: "0", label: "All time" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];

function ApprovalsContent() {
  const { data } = useHR();
  const actor = useActor();
  const params = useSearchParams();
  const [kind, setKind] = useState("");
  const [period, setPeriod] = useState("0");
  const [view, setView] = useState<string | null>(null);
  const requests = data.approvals ?? [];
  const id = actor?.id ?? "";
  const views: Record<string, ApprovalRequest[]> = {
    pending: requests.filter((r) => canDecide(r, id)),
    completed: requests.filter((r) =>
      r.decisions.some((d) => d.employeeId === id),
    ),
    initiated: requests.filter((r) => r.initiatedBy === id),
  };
  const tab = Object.hasOwn(views, params.get("tab") ?? "")
    ? params.get("tab")!
    : "pending";
  const from = asDate(today());
  from.setDate(from.getDate() - Number(period));
  const rows = views[tab].filter(
    (r) =>
      (!kind || r.kind === kind) &&
      (period === "0" || r.createdOn >= dateKey(from)),
  );
  const open = requests.find((r) => r.id === view);
  return (
    <>
      <PageHeading
        title="Approvals"
        description="Payroll and salary changes that need someone's approval."
      >
        <ActorPicker />
        <Link className="outline-link" href={SETUP}>
          <Settings2 size={16} />
          Workflow setup
        </Link>
      </PageHeading>
      <PageTabs
        tabs={[
          { key: "pending", label: `Pending approvals (${views.pending.length})` },
          { key: "completed", label: "Completed by me" },
          { key: "initiated", label: "Initiated by me" },
        ]}
        value={tab}
        label="Approval views"
        href={(key) =>
          key === "pending" ? "/approvals" : `/approvals?tab=${key}`
        }
      />
      <Panel title="Requests" description={actor?.name}>
        <div className="table-toolbar">
          <div className="filter-group">
            <FilterSelect
              label="Approval type"
              value={kind}
              onChange={setKind}
              options={[
                { value: "", label: "All types" },
                ...WORKFLOW_KINDS.map((k) => ({ value: k.key, label: k.label })),
              ]}
            />
            <FilterSelect
              label="Approval period"
              value={period}
              onChange={setPeriod}
              options={PERIODS}
            />
          </div>
        </div>
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Requested by</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Request</TableHead>
                <TableHead>Sent</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r, i) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <Person name={r.initiatorName} index={i} />
                  </TableCell>
                  <TableCell>{workflowLabel(r.kind)}</TableCell>
                  <TableCell>{summary(r)}</TableCell>
                  <TableCell>{prettyDate(r.createdOn)}</TableCell>
                  <TableCell>{progress(r)}</TableCell>
                  <TableCell>
                    <Status value={r.state} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      aria-label={`Open ${workflowLabel(r.kind)} for ${summary(r)}`}
                      onClick={() => setView(r.id)}
                    >
                      <Eye size={15} />
                      Open
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : !requests.length && !hasWorkflows(data) ? (
          <div className="pb-6 text-center">
            <Empty
              title="No workflow found"
              description="Create a workflow to have payroll and salary changes approved first."
            />
            <Link className="primary-link inline-flex" href={SETUP}>
              Create workflow
            </Link>
          </div>
        ) : (
          <Empty
            title="No requests in this view"
            description="Choose another tab, filter, or person."
          />
        )}
      </Panel>
      <Modal
        wide
        open={!!open}
        onOpenChange={(v) => !v && setView(null)}
        title={open ? workflowLabel(open.kind) : "Request"}
        description={open ? summary(open) : "Approval request"}
      >
        {open && (
          <RequestDetails
            key={open.id}
            request={open}
            actorId={id}
            close={() => setView(null)}
          />
        )}
      </Modal>
    </>
  );
}

export function ApprovalsPage() {
  return (
    <Suspense fallback={<p>Loading approvals…</p>}>
      <ApprovalsContent />
    </Suspense>
  );
}

const EFFECTS: Record<WorkflowKind, string> = {
  "edit-payroll": "Edited payroll amounts apply only after they are approved.",
  "finalize-payroll":
    "Payroll is finalized, and payslips are created, by the last approval.",
  "salary-revision":
    "Salary changes to existing employees apply only after they are approved.",
};

export function WorkflowSettings({ kind }: { kind: WorkflowKind }) {
  const { data, update } = useHR();
  const saved = workflowFor(data, kind);
  const [levels, setLevels] = useState<ApprovalLevel[]>(
    () => structuredClone(saved) ?? [{ approverIds: [], min: 1 }],
  );
  const [error, setError] = useState("");
  const [turnOff, setTurnOff] = useState(false);
  const label = workflowLabel(kind);
  const person = (id: string) => data.employees.find((e) => e.id === id);
  const change = (at: number, level: ApprovalLevel) => {
    setLevels(
      levels.map((l, i) =>
        i === at
          ? {
              ...level,
              min: Math.max(1, Math.min(level.min, level.approverIds.length)),
            }
          : l,
      ),
    );
    setError("");
  };
  function store(next?: ApprovalLevel[]) {
    return update((d) => {
      const { [kind]: _old, ...others } = d.config.workflows ?? {};
      return {
        ...d,
        config: {
          ...d.config,
          workflows: next ? { ...others, [kind]: next } : others,
        },
      };
    });
  }
  function save() {
    const problem = workflowError(data, levels);
    setError(problem);
    if (!problem && store(levels))
      toast.success(`${label} workflow saved. It applies to new requests.`);
  }
  return (
    <Panel
      title={`${label} workflow`}
      description={EFFECTS[kind]}
      action={<Status value={saved ? "Active" : "Inactive"} />}
    >
      <div className="settings-form form-stack">
        {levels.map((level, i) => {
          const names = level.approverIds.map((id) => person(id)?.name ?? "Unknown");
          return (
            <section className="company-section" key={i} aria-label={`Level ${i + 1}`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="muted text-sm">Add approvers</p>
                  <h3>Level {i + 1}</h3>
                </div>
                {levels.length > 1 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove level ${i + 1}`}
                    onClick={() => setLevels(levels.filter((_, at) => at !== i))}
                  >
                    <Trash2 size={16} />
                  </Button>
                )}
              </div>
              <SearchSelect
                key={level.approverIds.join()}
                label={`Level ${i + 1} approvers`}
                placeholder="Search and add approvers"
                value=""
                onChange={(id) =>
                  id &&
                  change(i, { ...level, approverIds: [...level.approverIds, id] })
                }
                options={data.employees
                  .filter(
                    (e) =>
                      e.status === "Active" && !level.approverIds.includes(e.id),
                  )
                  .map((e) => ({
                    value: e.id,
                    label: `${e.name} (${e.code ?? e.id})`,
                  }))}
              />
              {names.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {level.approverIds.map((id, at) => (
                    <Button
                      key={id}
                      variant="secondary"
                      size="sm"
                      aria-label={`Remove ${names[at]} from level ${i + 1}`}
                      onClick={() =>
                        change(i, {
                          ...level,
                          approverIds: level.approverIds.filter((a) => a !== id),
                        })
                      }
                    >
                      {names[at]}
                      {person(id)?.status === "Archived" && " (archived)"}
                      <X size={14} />
                    </Button>
                  ))}
                </div>
              )}
              <Field label="Minimum approvers">
                <FilterSelect
                  label={`Level ${i + 1} minimum approvers`}
                  value={String(level.min)}
                  disabled={!names.length}
                  onChange={(v) => change(i, { ...level, min: Number(v) })}
                  options={Array.from(
                    { length: Math.max(1, names.length) },
                    (_, n) => String(n + 1),
                  )}
                />
                {names.length > 0 && (
                  <p className="muted text-sm">
                    {names.length === level.min
                      ? `${names.join(" and ")} must approve at Level ${i + 1}.`
                      : `Any ${level.min} of ${names.length} approvers must approve at Level ${i + 1}.`}
                  </p>
                )}
              </Field>
            </section>
          );
        })}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="form-actions">
          <Button
            variant="outline"
            onClick={() => setLevels([...levels, { approverIds: [], min: 1 }])}
          >
            <Plus size={16} />
            Add level
          </Button>
          {saved && (
            <Button variant="outline" onClick={() => setTurnOff(true)}>
              Turn off
            </Button>
          )}
          <Button onClick={save}>Save workflow</Button>
        </div>
      </div>
      <Modal
        open={turnOff}
        onOpenChange={setTurnOff}
        title={`Turn off ${label} approvals?`}
        description="New changes will apply right away. Requests already waiting still need a decision."
      >
        <div className="form-actions">
          <Button variant="outline" onClick={() => setTurnOff(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (store()) {
                setTurnOff(false);
                setLevels([{ approverIds: [], min: 1 }]);
                toast.success(`${label} approvals turned off.`);
              }
            }}
          >
            Turn off
          </Button>
        </div>
      </Modal>
    </Panel>
  );
}

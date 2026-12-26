"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Plus,
  Check,
  X,
  Pencil,
  Trash2,
  RotateCcw,
  Settings2,
  Umbrella,
  Hourglass,
  CircleCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  Person,
  FilterSelect,
  Modal,
  Field,
  DatePicker,
  Status,
  Empty,
  SearchInput,
} from "./shared";
import {
  daysBetween,
  prettyDate,
  today,
  usedLeave,
  reservedLeave,
  validateLeave,
  type Leave,
} from "@/lib/hr";

/** `employeeId` fixes the employee, for someone applying for their own leave. */
export function LeaveForm({
  request,
  employeeId,
  close,
}: {
  request?: Leave;
  employeeId?: string;
  close: () => void;
}) {
  const { data, update } = useHR();
  const firstType = data.config.attendance.leaveTypes.find((t) => t.active);
  const [form, setForm] = useState<Leave>(
    request
      ? { ...request, status: "Pending" }
      : {
          id: crypto.randomUUID(),
          employeeId:
            employeeId ??
            data.employees.find((e) => e.status === "Active")?.id ??
            "",
          type: firstType?.name ?? "",
          typeId: firstType?.id ?? "",
          start: today(),
          end: today(),
          reason: "",
          status: "Pending",
        },
  );
  const [error, setError] = useState("");
  const type = data.config.attendance.leaveTypes.find(
    (t) => t.id === form.typeId,
  );
  const remaining =
    data.config.attendance.annualLeaveDays -
    reservedLeave(data, form.employeeId, form.start.slice(0, 4), form.id);
  function submit(e: FormEvent) {
    e.preventDefault();
    const message = validateLeave(data, form);
    if (message) return setError(message);
    if (!form.reason.trim()) return setError("Enter a reason for leave.");
    if (
      update((d) => {
        const message = validateLeave(d, form);
        if (message) throw new Error(message);
        const value = {
          ...form,
          type: type!.name,
          reason: form.reason.trim(),
          status: "Pending" as const,
        };
        return {
          ...d,
          leaves: request
            ? d.leaves.map((l) => (l.id === form.id ? value : l))
            : [...d.leaves, value],
        };
      })
    ) {
      toast.success(
        request
          ? "Leave updated and submitted for approval."
          : "Leave request submitted.",
      );
      close();
    }
  }
  return (
    <form className="form-stack" onSubmit={submit}>
      {!employeeId && (
        <Field label="Employee">
          <FilterSelect
            label="Employee"
            value={form.employeeId}
            onChange={(employeeId) => setForm({ ...form, employeeId })}
            options={[
              { value: "", label: "Choose employee" },
              ...data.employees
                .filter((e) => e.status === "Active" || e.id === form.employeeId)
                .map((e) => ({
                  value: e.id,
                  label: `${e.name}${e.status === "Archived" ? " (archived)" : ""}`,
                })),
            ]}
          />
        </Field>
      )}
      <Field label="Leave type">
        <FilterSelect
          label="Leave type"
          value={form.typeId ?? ""}
          onChange={(typeId) =>
            setForm({
              ...form,
              typeId,
              type:
                data.config.attendance.leaveTypes.find((t) => t.id === typeId)
                  ?.name ?? "",
            })
          }
          options={[
            { value: "", label: "Choose leave type" },
            ...data.config.attendance.leaveTypes
              .filter((t) => t.active || t.id === form.typeId)
              .map((t) => ({
                value: t.id,
                label: `${t.name} (${t.paid ? "paid" : "unpaid"})${t.active ? "" : " — inactive"}`,
              })),
          ]}
        />
      </Field>
      <div className="form-grid">
        <Field label="Start date">
          <DatePicker
            label="Leave start date"
            value={form.start}
            onChange={(start) => setForm({ ...form, start })}
          />
        </Field>
        <Field label="End date">
          <DatePicker
            label="Leave end date"
            value={form.end}
            onChange={(end) => setForm({ ...form, end })}
          />
        </Field>
      </div>
      <Field label="Reason">
        <Textarea
          aria-label="Reason"
          required
          maxLength={500}
          value={form.reason}
          onChange={(e) => setForm({ ...form, reason: e.target.value })}
        />
      </Field>
      <div className="info-strip">
        <span>
          {Math.max(0, daysBetween(form.start, form.end)) || 0} calendar days
          requested
        </span>
        <strong>
          {type?.paid === false
            ? "Unpaid leave"
            : `${remaining} paid days available`}
        </strong>
      </div>
      <p className="muted text-sm">
        Paid leave types share {data.config.attendance.annualLeaveDays} calendar
        days per year. Pending requests reserve days. Unpaid leave does not use
        this allowance.
      </p>
      {request?.status === "Approved" && (
        <p className="info-notice">
          Saving changes returns this request to Pending. Its previous approval
          will be removed from attendance and payroll drafts.
        </p>
      )}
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
          {request ? "Save leave request" : "Submit request"}
        </Button>
      </div>
    </form>
  );
}

export function LeavePage() {
  const { data, update } = useHR();
  const [edit, setEdit] = useState<Leave | "new" | null>(null);
  const [status, setStatus] = useState("All requests");
  const [search, setSearch] = useState("");
  const [year, setYear] = useState(today().slice(0, 4));
  const [action, setAction] = useState<{
    id: string;
    kind: "reject" | "cancel" | "delete" | "edit";
  } | null>(null);
  const active = data.employees.filter((e) => e.status === "Active");
  const filtered = data.leaves
    .filter(
      (l) =>
        (status === "All requests" || l.status === status) &&
        data.employees
          .find((e) => e.id === l.employeeId)
          ?.name.toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort((a, b) => b.start.localeCompare(a.start));
  function decide(id: string, approve: boolean) {
    if (
      update((d) => {
        const l = d.leaves.find((l) => l.id === id);
        if (!l || l.status !== "Pending")
          throw new Error("This request is no longer pending.");
        const error = approve ? validateLeave(d, l, true) : "";
        if (error) throw new Error(error);
        return {
          ...d,
          leaves: d.leaves.map((l) =>
            l.id === id
              ? { ...l, status: approve ? "Approved" : "Rejected" }
              : l,
          ),
        };
      })
    ) {
      setAction(null);
      toast.success(
        approve ? "Leave approved and calendar updated." : "Request rejected.",
      );
    }
  }
  function applyAction() {
    if (!action) return;
    if (action.kind === "edit") {
      const request = data.leaves.find((l) => l.id === action.id);
      if (request) setEdit(request);
      setAction(null);
      return;
    }
    if (action.kind === "reject") return decide(action.id, false);
    const kind = action.kind;
    if (
      update((d) => ({
        ...d,
        leaves:
          kind === "delete"
            ? d.leaves.filter((l) => l.id !== action.id)
            : d.leaves.map((l) =>
                l.id === action.id ? { ...l, status: "Cancelled" } : l,
              ),
      }))
    ) {
      setAction(null);
      toast.success(
        kind === "delete"
          ? "Leave request deleted."
          : "Leave cancelled. Balance and attendance updated.",
      );
    }
  }
  return (
    <>
      <PageHeading
        title="Leave"
        description="Submit, review, edit, or cancel employee leave."
      >
        <Link className="outline-link" href="/settings?tab=attendance">
          <Settings2 size={16} />
          Leave settings
        </Link>
        <Button onClick={() => setEdit("new")}>
          <Plus size={16} />
          Request leave
        </Button>
      </PageHeading>
      <div className="metrics-grid three-metrics">
        <Metric
          label="Awaiting approval"
          value={data.leaves.filter((l) => l.status === "Pending").length}
          detail="Requests waiting for approval"
          icon={<Hourglass size={19} />}
          tone="peach"
        />
        <Metric
          label="Paid days used this year"
          value={data.employees.reduce(
            (s, e) => s + usedLeave(data, e.id, today().slice(0, 4)),
            0,
          )}
          detail="Approved paid leave across all employees"
          icon={<CircleCheck size={19} />}
          tone="green"
        />
        <Metric
          label="Annual paid allowance"
          value={`${data.config.attendance.annualLeaveDays} days`}
          detail="Calendar days per employee"
          icon={<Umbrella size={19} />}
        />
      </div>
      <Panel
        title="Leave requests"
        description="Changes update attendance, calendar entries, and draft payroll calculations."
      >
        <div className="table-toolbar">
          <SearchInput value={search} onChange={setSearch} />
          <FilterSelect
            label="Request status"
            value={status}
            onChange={setStatus}
            options={[
              "All requests",
              "Pending",
              "Approved",
              "Rejected",
              "Cancelled",
            ]}
          />
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Dates</TableHead>
              <TableHead>Days</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((l, i) => {
              const e = data.employees.find((e) => e.id === l.employeeId)!;
              return (
                <TableRow key={l.id}>
                  <TableCell>
                    <Person name={e.name} subtitle={e.department} index={i} />
                  </TableCell>
                  <TableCell>
                    {l.type}
                    <span className="person-subtitle">
                      {data.config.attendance.leaveTypes.find(
                        (t) => t.id === l.typeId,
                      )?.paid
                        ? "Paid"
                        : "Unpaid"}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="date-range">
                      <span>{prettyDate(l.start)}</span>
                      {l.start !== l.end && (
                        <span className="muted">to {prettyDate(l.end)}</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>{daysBetween(l.start, l.end)}</TableCell>
                  <TableCell className="max-w-48 whitespace-normal text-sm">
                    {l.reason}
                  </TableCell>
                  <TableCell>
                    <Status value={l.status} />
                  </TableCell>
                  <TableCell>
                    <div className="row-actions">
                      {l.status === "Pending" && (
                        <>
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={`Approve ${e.name}`}
                            onClick={() => decide(l.id, true)}
                          >
                            <Check size={16} />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={`Reject ${e.name}`}
                            onClick={() =>
                              setAction({ id: l.id, kind: "reject" })
                            }
                          >
                            <X size={16} />
                          </Button>
                        </>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit leave for ${e.name}`}
                        onClick={() =>
                          l.status === "Approved"
                            ? setAction({ id: l.id, kind: "edit" })
                            : setEdit(l)
                        }
                      >
                        <Pencil size={15} />
                      </Button>
                      {["Pending", "Approved"].includes(l.status) && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Cancel leave for ${e.name}`}
                          onClick={() =>
                            setAction({ id: l.id, kind: "cancel" })
                          }
                        >
                          <RotateCcw size={15} />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete leave for ${e.name}`}
                        onClick={() => setAction({ id: l.id, kind: "delete" })}
                      >
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {!filtered.length && <Empty title="No requests in this view" />}
      </Panel>
      <Panel
        title="Leave balances"
        description="Approved paid days and days reserved by pending requests."
        action={
          <Input
            className="config-number"
            aria-label="Leave balance year"
            type="number"
            min="1900"
            max="9998"
            step="1"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        }
      >
        <div className="balances-grid">
          {active.map((e, i) => {
            const used = usedLeave(data, e.id, year);
            const reserved = reservedLeave(data, e.id, year);
            return (
              <div className="balance-item" key={e.id}>
                <Person
                  name={e.name}
                  subtitle={`${used} used · ${Math.max(0, data.config.attendance.annualLeaveDays - reserved)} available`}
                  index={i}
                />
                <div className="balance-track">
                  <span
                    style={{
                      width: `${data.config.attendance.annualLeaveDays ? Math.min(100, (used / data.config.attendance.annualLeaveDays) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Panel>
      <Modal
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title={edit === "new" ? "Request leave" : "Edit leave request"}
        description="Choose an employee, leave type, and dates."
      >
        {edit && (
          <LeaveForm
            request={edit === "new" ? undefined : edit}
            close={() => setEdit(null)}
          />
        )}
      </Modal>
      <Modal
        open={!!action}
        onOpenChange={(v) => !v && setAction(null)}
        title={
          action?.kind === "edit"
            ? "Edit approved leave?"
            : action?.kind === "delete"
              ? "Delete leave request?"
              : action?.kind === "cancel"
                ? "Cancel this leave?"
                : "Reject this request?"
        }
        description={
          action?.kind === "edit"
            ? "Saving your edits will require a new approval. The previous approval is kept if you close the form without saving."
            : "Leave balances, attendance, calendar entries, and draft payroll will reflect this change."
        }
      >
        <div className="form-actions">
          <Button variant="outline" onClick={() => setAction(null)}>
            Keep request
          </Button>
          <Button
            variant={action?.kind === "edit" ? "default" : "destructive"}
            onClick={applyAction}
          >
            {action?.kind === "edit"
              ? "Continue editing"
              : action?.kind === "delete"
                ? "Delete request"
                : action?.kind === "cancel"
                  ? "Cancel leave"
                  : "Reject request"}
          </Button>
        </div>
      </Modal>
    </>
  );
}

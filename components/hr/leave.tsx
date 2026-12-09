"use client";

import { useState, type FormEvent } from "react";
import { Plus, Check, X, Umbrella, Hourglass, CircleCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
  validateLeave,
  type Leave,
} from "@/lib/hr";

function LeaveForm({ close }: { close: () => void }) {
  const { data, update } = useHR();
  const active = data.employees.filter((e) => e.status === "Active");
  const [form, setForm] = useState<Leave>({
    id: crypto.randomUUID(),
    employeeId: active[0]?.id ?? "",
    type: "Annual",
    start: today(),
    end: today(),
    reason: "",
    status: "Pending",
  });
  const [error, setError] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    const message = validateLeave(data, form);
    if (message) return setError(message);
    if (!form.reason.trim())
      return setError("Add a short reason for the request.");
    update((d) => ({
      ...d,
      leaves: [...d.leaves, { ...form, reason: form.reason.trim() }],
    }));
    toast.success("Leave request submitted.");
    close();
  }
  return (
    <form className="form-stack" onSubmit={submit}>
      <Field label="Employee">
        <FilterSelect
          label="Employee"
          value={form.employeeId}
          onChange={(employeeId) => setForm({ ...form, employeeId })}
          options={active.map((e) => ({ value: e.id, label: e.name }))}
        />
      </Field>
      <Field label="Leave type">
        <FilterSelect
          label="Leave type"
          value={form.type}
          onChange={(type) => setForm({ ...form, type: type as Leave["type"] })}
          options={["Annual", "Sick", "Personal"]}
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
        <textarea
          aria-label="Reason"
          required
          maxLength={500}
          placeholder="Enter the reason for leave"
          value={form.reason}
          onChange={(e) => setForm({ ...form, reason: e.target.value })}
        />
      </Field>
      <div className="info-strip">
        <span>
          {Math.max(0, daysBetween(form.start, form.end))} calendar days
          requested
        </span>
        <strong>
          {24 - usedLeave(data, form.employeeId, form.start.slice(0, 4))} days
          available
        </strong>
      </div>
      <p className="muted text-sm">
        Demo policy: 24 calendar days per person per year, shared across leave
        types. Pending requests reserve available days.
      </p>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="form-actions">
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" disabled={!active.length}>
          Submit request
        </Button>
      </div>
    </form>
  );
}
export function LeavePage() {
  const { data, update } = useHR();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("All requests");
  const [search, setSearch] = useState("");
  const year = today().slice(0, 4);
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
  const [reject, setReject] = useState<string | null>(null);
  function decide(id: string, approve: boolean) {
    const l = data.leaves.find((l) => l.id === id)!;
    const error = approve ? validateLeave(data, l, true) : "";
    if (error) return toast.error(error);
    update((d) => ({
      ...d,
      leaves: d.leaves.map((l) =>
        l.id === id && l.status === "Pending"
          ? { ...l, status: approve ? "Approved" : "Rejected" }
          : l,
      ),
    }));
    setReject(null);
    toast.success(
      approve ? "Leave approved and calendar updated." : "Request rejected.",
    );
  }
  return (
    <>
      <PageHeading
        title="Leave"
        description="Submit leave requests and approve or reject them."
      >
        <Button onClick={() => setOpen(true)}>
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
          label="Approved days this year"
          value={data.leaves
            .filter((l) => l.status === "Approved")
            .reduce(
              (s, l) =>
                s +
                Math.max(
                  0,
                  daysBetween(
                    l.start < `${year}-01-01` ? `${year}-01-01` : l.start,
                    l.end > `${year}-12-31` ? `${year}-12-31` : l.end,
                  ),
                ),
              0,
            )}
          detail={`${year} · Across all employees`}
          icon={<CircleCheck size={19} />}
          tone="green"
        />
        <Metric
          label="Annual allowance"
          value="24 days"
          detail="Per employee · All leave types combined"
          icon={<Umbrella size={19} />}
        />
      </div>
      <Panel
        title="Leave requests"
        description="Review leave dates, reasons, and status."
      >
        <div className="table-toolbar">
          <SearchInput value={search} onChange={setSearch} />
          <FilterSelect
            label="Request status"
            value={status}
            onChange={setStatus}
            options={["All requests", "Pending", "Approved", "Rejected"]}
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
              <TableHead className="text-right">Review</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((l, i) => {
              const e = data.employees.find((e) => e.id === l.employeeId);
              return (
                <TableRow key={l.id}>
                  <TableCell>
                    <Person
                      name={e?.name ?? "Former employee"}
                      subtitle={e?.department}
                      index={i}
                    />
                  </TableCell>
                  <TableCell>{l.type}</TableCell>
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
                    {l.status === "Pending" ? (
                      <div className="row-actions">
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={`Approve ${e?.name}`}
                          onClick={() => decide(l.id, true)}
                        >
                          <Check size={16} />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={`Reject ${e?.name}`}
                          onClick={() => setReject(l.id)}
                        >
                          <X size={16} />
                        </Button>
                      </div>
                    ) : (
                      <span className="muted text-sm">Reviewed</span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {!filtered.length && <Empty title="No requests in this view" />}
      </Panel>
      <Panel
        title={`${year} leave balances`}
        description="Each employee has 24 leave days per year."
      >
        <div className="balances-grid">
          {active.map((e, i) => {
            const used = usedLeave(data, e.id, year);
            return (
              <div className="balance-item" key={e.id}>
                <Person
                  name={e.name}
                  subtitle={`${used} used · ${Math.max(0, 24 - used)} remaining`}
                  index={i}
                />
                <div className="balance-track">
                  <span
                    style={{ width: `${Math.min(100, (used / 24) * 100)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Panel>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Request leave"
        description="Choose an employee and enter the leave dates."
      >
        {open && <LeaveForm close={() => setOpen(false)} />}
      </Modal>
      <Modal
        open={reject !== null}
        onOpenChange={(v) => {
          if (!v) setReject(null);
        }}
        title="Reject this request?"
        description="The request will be marked as rejected and its reserved days released."
      >
        <div className="form-actions">
          <Button variant="outline" onClick={() => setReject(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => reject && decide(reject, false)}
          >
            Reject request
          </Button>
        </div>
      </Modal>
    </>
  );
}

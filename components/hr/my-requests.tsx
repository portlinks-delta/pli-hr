"use client";

import { useState, type FormEvent } from "react";
import {
  CircleCheck,
  Hourglass,
  Pencil,
  Plus,
  Send,
  Trash2,
  Undo2,
  Umbrella,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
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
import { LeaveForm } from "./leave";
import {
  Empty,
  Field,
  FilterSelect,
  Metric,
  Modal,
  Panel,
  Status,
} from "./shared";
import {
  attendanceFor,
  attendanceRequestError,
  attendanceTimingFor,
  attendanceWorkMinutes,
  daysBetween,
  formatDuration,
  formatTime12h,
  holidayOn,
  isEmployed,
  isWorkingDay,
  pendingRequests,
  prettyDate,
  REQUEST_STATUSES,
  requestDayError,
  reservedLeave,
  today,
  usedLeave,
  type AttendanceRequest,
  type Employee,
} from "@/lib/hr";

/** What a request asks for, in words. Also used by the admin list. */
export function requestText(r: AttendanceRequest) {
  if (r.kind === "delete") return "Delete attendance";
  if (r.status === "Absent" || !r.checkIn || !r.checkOut) return r.status;
  return `${r.status} · ${formatTime12h(r.checkIn)} – ${formatTime12h(r.checkOut)}`;
}

function ChangeAttendance({
  employee,
  date,
  close,
}: {
  employee: Employee;
  date: string;
  close: () => void;
}) {
  const { data, update } = useHR();
  const timings = data.config.attendance.timings;
  const record = data.attendance.find(
    (a) => a.employeeId === employee.id && a.date === date,
  );
  const timing = attendanceTimingFor(data, record);
  const [status, setStatus] = useState<AttendanceRequest["status"]>(
    record && record.status !== "On leave" ? record.status : "Present",
  );
  const [timingId, setTimingId] = useState(timing.id);
  const [checkIn, setCheckIn] = useState(record?.checkIn || timing.start);
  const [checkOut, setCheckOut] = useState(record?.checkOut || timing.end);
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState("");

  function send(kind: AttendanceRequest["kind"]) {
    const request: AttendanceRequest = {
      id: crypto.randomUUID(),
      employeeId: employee.id,
      date,
      kind,
      status,
      ...(kind === "change" &&
        status !== "Absent" && { timingId, checkIn, checkOut }),
      remarks: remarks.trim(),
      state: "Pending",
      createdOn: today(),
    };
    const problem = attendanceRequestError(data, request);
    if (problem) return setError(problem);
    if (
      update((d) => {
        const problem = attendanceRequestError(d, request);
        if (problem) throw new Error(problem);
        return {
          ...d,
          attendanceRequests: [...(d.attendanceRequests ?? []), request],
        };
      })
    ) {
      toast.success("Request sent to HR for approval.");
      close();
    }
  }

  return (
    <form
      className="form-stack"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        send("change");
      }}
    >
      <Field label="Status">
        <FilterSelect
          label="Requested status"
          value={status}
          onChange={(v) => setStatus(v as AttendanceRequest["status"])}
          options={[...REQUEST_STATUSES]}
        />
      </Field>
      {status !== "Absent" && (
        <>
          <Field label="Shift timing">
            <FilterSelect
              label="Requested shift"
              value={timingId}
              onChange={(id) => {
                setTimingId(id);
                const next = timings.find((t) => t.id === id);
                if (next) {
                  setCheckIn(next.start);
                  setCheckOut(next.end);
                }
              }}
              options={timings.map((t) => ({ value: t.id, label: t.label }))}
            />
          </Field>
          <Field label="Check in">
            <Input
              aria-label="Requested check in"
              type="time"
              required
              value={checkIn}
              onChange={(e) => setCheckIn(e.target.value)}
            />
          </Field>
          <Field label="Check out">
            <Input
              aria-label="Requested check out"
              type="time"
              required
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
            />
          </Field>
        </>
      )}
      <Field label="Remarks (optional)">
        <Textarea
          aria-label="Remarks"
          placeholder="For example, forgot to punch out"
          maxLength={500}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
        />
      </Field>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="form-actions flex-wrap">
        {record && (
          <Button
            type="button"
            variant="destructive"
            className="sm:mr-auto"
            onClick={() => send("delete")}
          >
            <Trash2 size={16} />
            Request deletion
          </Button>
        )}
        <Button type="button" variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button type="submit">
          <Send size={16} />
          Send request
        </Button>
      </div>
    </form>
  );
}

/** The employee's own correction requests; pending ones can be withdrawn. */
function OpenRequests({ employee }: { employee: Employee }) {
  const { data, update } = useHR();
  const [selected, setSelected] = useState<string[]>([]);
  const requests = (data.attendanceRequests ?? [])
    .filter((r) => r.employeeId === employee.id)
    .sort(
      (a, b) =>
        Number(b.state === "Pending") - Number(a.state === "Pending") ||
        b.date.localeCompare(a.date),
    );
  const chosen = requests.filter(
    (r) => r.state === "Pending" && selected.includes(r.id),
  );
  if (!requests.length) return null;
  return (
    <Panel
      title="My requests"
      description="Attendance changes after HR approves. Tick waiting requests to withdraw them."
      action={
        <Button
          variant="outline"
          disabled={!chosen.length}
          onClick={() => {
            const ids = new Set(chosen.map((r) => r.id));
            if (
              update((d) => ({
                ...d,
                // Keep any that HR decided in the meantime.
                attendanceRequests: d.attendanceRequests?.filter(
                  (r) => !(ids.has(r.id) && r.state === "Pending"),
                ),
              }))
            ) {
              setSelected([]);
              toast.success("Request withdrawn.");
            }
          }}
        >
          <Undo2 size={16} />
          Withdraw selected
        </Button>
      }
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>
              <span className="sr-only">Select</span>
            </TableHead>
            <TableHead>Date</TableHead>
            <TableHead>Requested</TableHead>
            <TableHead>Remarks</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {requests.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                {r.state === "Pending" && (
                  <Checkbox
                    aria-label={`Select request for ${prettyDate(r.date)}`}
                    checked={selected.includes(r.id)}
                    onCheckedChange={(checked) =>
                      setSelected(
                        checked
                          ? [...selected, r.id]
                          : selected.filter((id) => id !== r.id),
                      )
                    }
                  />
                )}
              </TableCell>
              <TableCell>{prettyDate(r.date)}</TableCell>
              <TableCell>{requestText(r)}</TableCell>
              <TableCell className="max-w-64 whitespace-normal">
                {r.remarks || "—"}
              </TableCell>
              <TableCell>
                <Status value={r.state} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  );
}

/** Requests and the day-by-day list, shown under the month calendar. */
export function MyAttendanceDays({
  employee,
  days,
}: {
  employee: Employee;
  days: string[];
}) {
  const { data } = useHR();
  const [edit, setEdit] = useState<string | null>(null);
  const open = new Set(
    pendingRequests(data, employee.id).map((r) => r.date),
  );
  const rows = days
    .filter((day) => day <= today() && isEmployed(employee, day))
    .reverse();
  return (
    <>
      <OpenRequests employee={employee} />
      <Panel
        title="Attendance by day"
        description="Something wrong, like a missed punch? Use the edit icon to ask HR to correct it."
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Check in</TableHead>
              <TableHead>Check out</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead>Remarks</TableHead>
              <TableHead className="text-right">Edit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((day) => {
              const record = data.attendance.find(
                (a) => a.employeeId === employee.id && a.date === day,
              );
              const status = attendanceFor(data, employee.id, day);
              const off = !isWorkingDay(data, day) && !record;
              const worked = ["Present", "Remote"].includes(status);
              const minutes = worked
                ? attendanceWorkMinutes(
                    record,
                    attendanceTimingFor(data, record),
                  )
                : null;
              const blocked = open.has(day)
                ? "A request for this day is already waiting for approval."
                : requestDayError(data, employee.id, day);
              return (
                <TableRow key={day}>
                  <TableCell>
                    {prettyDate(day, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </TableCell>
                  <TableCell>
                    {off ? (
                      <span className="muted">
                        {holidayOn(data, day)?.title ?? "Day off"}
                      </span>
                    ) : (
                      <Status value={status} />
                    )}
                  </TableCell>
                  <TableCell>
                    {worked && record?.checkIn
                      ? formatTime12h(record.checkIn)
                      : "—"}
                  </TableCell>
                  <TableCell>
                    {worked && record?.checkOut
                      ? formatTime12h(record.checkOut)
                      : "—"}
                  </TableCell>
                  <TableCell>
                    {minutes !== null ? formatDuration(minutes) : "—"}
                  </TableCell>
                  <TableCell className="max-w-56 whitespace-normal">
                    {open.has(day) ? "Waiting for approval" : record?.note || "—"}
                  </TableCell>
                  <TableCell>
                    <div className="row-actions">
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={!!blocked}
                        title={blocked || "Change attendance"}
                        aria-label={`Change attendance for ${prettyDate(day)}`}
                        onClick={() => setEdit(day)}
                      >
                        <Pencil size={15} />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {!rows.length && (
          <Empty
            title="No attendance yet"
            description="There are no days to show for this month."
          />
        )}
      </Panel>
      <Modal
        open={edit !== null}
        onOpenChange={(v) => !v && setEdit(null)}
        title="Change attendance"
        description={
          edit
            ? `${prettyDate(edit)} · HR approves this before anything changes.`
            : ""
        }
      >
        {edit && (
          <ChangeAttendance
            employee={employee}
            date={edit}
            close={() => setEdit(null)}
          />
        )}
      </Modal>
    </>
  );
}

export function MyLeave({
  employee,
  startApplying = false,
}: {
  employee: Employee;
  startApplying?: boolean;
}) {
  const { data, update } = useHR();
  const [applying, setApplying] = useState(startApplying);
  const year = today().slice(0, 4);
  const allowance = data.config.attendance.annualLeaveDays;
  const used = usedLeave(data, employee.id, year);
  const reserved = reservedLeave(data, employee.id, year);
  const leaves = data.leaves
    .filter((l) => l.employeeId === employee.id)
    .sort((a, b) => b.start.localeCompare(a.start));
  function withdraw(id: string) {
    if (
      update((d) => {
        if (!d.leaves.some((l) => l.id === id && l.status === "Pending"))
          throw new Error("This request is no longer pending.");
        return {
          ...d,
          leaves: d.leaves.map((l) =>
            l.id === id ? { ...l, status: "Cancelled" } : l,
          ),
        };
      })
    )
      toast.success("Leave request withdrawn.");
  }
  return (
    <>
      <div className="metrics-grid three-metrics">
        <Metric
          label="Available"
          value={Math.max(0, allowance - reserved)}
          detail={`of ${allowance} paid days in ${year}`}
          icon={<Umbrella size={18} />}
        />
        <Metric
          label="Used"
          value={used}
          detail="Approved paid leave"
          icon={<CircleCheck size={18} />}
          tone="green"
        />
        <Metric
          label="Waiting for approval"
          value={leaves.filter((l) => l.status === "Pending").length}
          detail="Requests sent to HR"
          icon={<Hourglass size={18} />}
          tone="peach"
        />
      </div>
      <Panel
        title="My leave requests"
        description="To change approved leave, ask HR."
        action={
          <Button onClick={() => setApplying(true)}>
            <Plus size={16} />
            Apply for leave
          </Button>
        }
      >
        {leaves.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Days</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {leaves.map((l) => (
                <TableRow key={l.id}>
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
                  <TableCell className="max-w-56 whitespace-normal">
                    {l.reason}
                  </TableCell>
                  <TableCell>
                    <Status value={l.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    {l.status === "Pending" && (
                      <Button
                        variant="outline"
                        aria-label={`Withdraw leave from ${prettyDate(l.start)}`}
                        onClick={() => withdraw(l.id)}
                      >
                        <Undo2 size={15} />
                        Withdraw
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty
            title="No leave requests yet"
            description="Apply for leave and HR will approve or reject it."
          />
        )}
      </Panel>
      <Modal
        open={applying}
        onOpenChange={setApplying}
        title="Apply for leave"
        description="Choose the leave type and dates. HR approves the request."
      >
        {applying && (
          <LeaveForm
            employeeId={employee.id}
            close={() => setApplying(false)}
          />
        )}
      </Modal>
    </>
  );
}

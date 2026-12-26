"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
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
import { useHR } from "./provider";
import { requestText } from "./my-requests";
import {
  Empty,
  FilterSelect,
  Modal,
  PageHeading,
  Panel,
  Person,
  Status,
} from "./shared";
import {
  approveAttendanceRequest,
  attendanceFor,
  formatTime12h,
  monthLabel,
  prettyDate,
  rejectAttendanceRequest,
  type AttendanceRequest,
  type HRData,
} from "@/lib/hr";

function currentText(data: HRData, r: AttendanceRequest) {
  const status = attendanceFor(data, r.employeeId, r.date);
  const record = data.attendance.find(
    (a) => a.employeeId === r.employeeId && a.date === r.date,
  );
  return ["Present", "Remote"].includes(status) &&
    record?.checkIn &&
    record.checkOut
    ? `${status} · ${formatTime12h(record.checkIn)} – ${formatTime12h(record.checkOut)}`
    : status;
}

/** Admin side: decide the corrections employees ask for in My Attendance. */
export function AttendanceRequestsPage() {
  const { data, update } = useHR();
  const [filter, setFilter] = useState("Pending");
  const [action, setAction] = useState<{
    request: AttendanceRequest;
    approve: boolean;
  } | null>(null);
  const employee = (id: string) => data.employees.find((e) => e.id === id);
  const rows = (data.attendanceRequests ?? [])
    .filter((r) => filter === "All requests" || r.state === filter)
    .sort((a, b) => b.date.localeCompare(a.date));
  const month = action?.request.date.slice(0, 7) ?? "";
  const run = data.payrolls.find((p) => p.month === month);

  function decide() {
    if (!action) return;
    const { request, approve } = action;
    if (
      update((d) =>
        approve
          ? approveAttendanceRequest(d, request.id)
          : rejectAttendanceRequest(d, request.id),
      )
    ) {
      setAction(null);
      toast.success(
        approve
          ? "Request approved and attendance updated."
          : "Request rejected.",
      );
    }
  }

  return (
    <>
      <PageHeading
        title="Attendance requests"
        description="Corrections employees ask for, such as a missed punch."
      />
      <Panel
        title="Requests"
        description="Attendance and payroll change only after you approve."
        action={
          <FilterSelect
            label="Attendance request status"
            value={filter}
            onChange={setFilter}
            options={["Pending", "Approved", "Rejected", "All requests"]}
          />
        }
      >
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Attendance now</TableHead>
                <TableHead>Requested</TableHead>
                <TableHead>Remarks</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r, i) => {
                const e = employee(r.employeeId)!;
                const label = `${e.name} for ${prettyDate(r.date)}`;
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <Person
                        name={e.name}
                        subtitle={`${e.code ?? e.id} · ${e.department}`}
                        index={i}
                      />
                    </TableCell>
                    <TableCell>{prettyDate(r.date)}</TableCell>
                    <TableCell>{currentText(data, r)}</TableCell>
                    <TableCell className="font-medium">
                      {requestText(r)}
                    </TableCell>
                    <TableCell className="max-w-56 whitespace-normal">
                      {r.remarks || "—"}
                    </TableCell>
                    <TableCell>
                      <Status value={r.state} />
                    </TableCell>
                    <TableCell>
                      <div className="row-actions">
                        {r.state === "Pending" && (
                          <>
                            <Button
                              variant="outline"
                              size="icon"
                              aria-label={`Approve ${label}`}
                              onClick={() =>
                                setAction({ request: r, approve: true })
                              }
                            >
                              <Check size={16} />
                            </Button>
                            <Button
                              variant="outline"
                              size="icon"
                              aria-label={`Reject ${label}`}
                              onClick={() =>
                                setAction({ request: r, approve: false })
                              }
                            >
                              <X size={16} />
                            </Button>
                          </>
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
            title="No requests in this view"
            description="Employees send corrections from My Attendance."
          />
        )}
      </Panel>
      <Modal
        open={action !== null}
        onOpenChange={(open) => !open && setAction(null)}
        title={action?.approve ? "Approve request?" : "Reject request?"}
        description={
          action?.approve
            ? "This updates the employee's attendance for the day."
            : "Attendance stays as it is."
        }
      >
        {action && (
          <div className="salary-breakdown">
            {[
              ["Employee", employee(action.request.employeeId)?.name ?? ""],
              ["Date", prettyDate(action.request.date)],
              ["Attendance now", currentText(data, action.request)],
              ["Requested", requestText(action.request)],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        )}
        {action?.approve && run && (
          <p className="info-notice">
            {run.status === "Finalized"
              ? `Payroll for ${monthLabel(month)} is finalized. Its payslips stay as they are unless you reopen and recalculate it.`
              : `Recalculate the ${monthLabel(month)} payroll draft after approving.`}
          </p>
        )}
        <div className="form-actions">
          <Button variant="outline" onClick={() => setAction(null)}>
            Cancel
          </Button>
          <Button
            variant={action?.approve ? "default" : "destructive"}
            onClick={decide}
          >
            {action?.approve ? "Approve request" : "Reject request"}
          </Button>
        </div>
      </Modal>
    </>
  );
}

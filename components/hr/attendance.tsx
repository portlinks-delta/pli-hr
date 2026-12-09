"use client";

import { useState } from "react";
import { Download, Clock3, Laptop, UserX, Umbrella } from "lucide-react";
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
  SearchInput,
  FilterSelect,
  DatePicker,
  Status,
  Empty,
} from "./shared";
import {
  attendanceFor,
  departments,
  downloadCSV,
  monthLabel,
  today,
  type AttendanceStatus,
} from "@/lib/hr";

export function AttendancePage() {
  const { data, update } = useHR();
  const [date, setDate] = useState(today());
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("All departments");
  const active = data.employees.filter(
    (e) => e.status === "Active" && e.joined <= date,
  );
  const filtered = active.filter(
    (e) =>
      `${e.name} ${e.role}`.toLowerCase().includes(search.toLowerCase()) &&
      (department === "All departments" || e.department === department),
  );
  const count = (status: AttendanceStatus) =>
    active.filter((e) => attendanceFor(data, e.id, date) === status).length;
  const monthRecords = data.attendance.filter(
    (a) =>
      a.date.startsWith(date.slice(0, 7)) &&
      active.some((e) => e.id === a.employeeId),
  );
  function mark(id: string, status: AttendanceStatus) {
    update((d) => ({
      ...d,
      attendance: [
        ...d.attendance.filter(
          (a) => !(a.employeeId === id && a.date === date),
        ),
        { employeeId: id, date, status },
      ],
    }));
    toast.success("Attendance updated.", { id: "attendance-saved" });
  }
  return (
    <>
      <PageHeading
        title="Attendance"
        description="Record daily attendance and view approved leave."
      >
        <Button
          variant="outline"
          onClick={() =>
            downloadCSV(`attendance-${date}.csv`, [
              ["Employee ID", "Name", "Department", "Date", "Status"],
              ...filtered.map((e) => [
                e.id,
                e.name,
                e.department,
                date,
                attendanceFor(data, e.id, date),
              ]),
            ])
          }
        >
          <Download size={16} />
          Export day
        </Button>
      </PageHeading>
      <div className="metrics-grid">
        <Metric
          label="In the office"
          value={count("Present")}
          detail="Employees marked present"
          icon={<Clock3 size={19} />}
          tone="green"
        />
        <Metric
          label="Working remotely"
          value={count("Remote")}
          detail="Employees working remotely"
          icon={<Laptop size={19} />}
          tone="blue"
        />
        <Metric
          label="Absent"
          value={count("Absent")}
          detail="Employees marked absent"
          icon={<UserX size={19} />}
          tone="peach"
        />
        <Metric
          label="On leave"
          value={count("On leave")}
          detail="Approved time away"
          icon={<Umbrella size={19} />}
        />
      </div>
      <Panel
        title="Daily attendance"
        description="Approved leave is synced automatically and cannot be overridden here."
        action={
          <DatePicker label="Attendance date" value={date} onChange={setDate} />
        }
      >
        <div className="table-toolbar">
          <SearchInput value={search} onChange={setSearch} />
          <FilterSelect
            label="Attendance department"
            value={department}
            onChange={setDepartment}
            options={["All departments", ...departments]}
          />
        </div>
        {date > today() && (
          <p className="info-notice">
            Future dates are read-only. Attendance can be marked on or before
            today.
          </p>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Update attendance</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((e, i) => {
              const status = attendanceFor(data, e.id, date);
              return (
                <TableRow key={e.id}>
                  <TableCell>
                    <Person name={e.name} subtitle={e.id} index={i} />
                  </TableCell>
                  <TableCell>{e.department}</TableCell>
                  <TableCell>{e.location}</TableCell>
                  <TableCell>
                    <Status value={status} />
                  </TableCell>
                  <TableCell className="text-right">
                    {status === "On leave" ? (
                      <span className="muted text-sm">
                        Synced from time off
                      </span>
                    ) : date > today() ? (
                      <span className="muted text-sm">Future date</span>
                    ) : (
                      <FilterSelect
                        label={`Attendance for ${e.name}`}
                        value={status}
                        onChange={(s) => mark(e.id, s as AttendanceStatus)}
                        options={[
                          "Unmarked",
                          "Present",
                          "Remote",
                          "Absent",
                        ].filter(
                          (s) => s !== "Unmarked" || status === "Unmarked",
                        )}
                      />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {!filtered.length && <Empty title="No employees for this date" />}
        <div className="panel-bottom">
          <span>
            {monthLabel(date.slice(0, 7))} ·{" "}
            {new Set(monthRecords.map((a) => a.date)).size} recorded days ·{" "}
            {
              monthRecords.filter((a) =>
                ["Present", "Remote"].includes(
                  attendanceFor(data, a.employeeId, a.date),
                ),
              ).length
            }{" "}
            present employee-days
          </span>
        </div>
      </Panel>
    </>
  );
}

"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Plus,
  Download,
  Mail,
  MapPin,
  BriefcaseBusiness,
  Pencil,
  Archive,
  Trash2,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { useHR } from "./provider";
import { downloadExcel } from "./excel";
import {
  PageHeading,
  Panel,
  Person,
  Status,
  SearchInput,
  FilterSelect,
  PlainButton,
  Modal,
  Field,
  DatePicker,
  Empty,
  Metric,
} from "./shared";
import {
  departmentNames,
  deleteEmployee,
  money,
  prettyDate,
  today,
  type Employee,
} from "@/lib/hr";

import { CustomValues } from "./custom-inputs";
import { customHeaders, customColumns } from "@/lib/hr";
import { EmployeeForm } from "./employee-form";
import { BulkImport } from "./bulk-import";
import { employeeTemplate, importEmployees } from "@/lib/hr";

export function Employees() {
  const { data, update } = useHR();
  const departments = departmentNames(data);
  const [remove, setRemove] = useState<Employee | null>(null);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("All departments");
  const [status, setStatus] = useState("Active");
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Employee | "new" | null>(null);
  const [profile, setProfile] = useState<Employee | null>(null);
  const [archive, setArchive] = useState<Employee | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new")) setEdit("new");
    if (params.get("search")) setSearch(params.get("search")!);
  }, []);
  const filtered = data.employees.filter(
    (e) =>
      (department === "All departments" || e.department === department) &&
      (status === "All statuses" || e.status === status) &&
      `${e.name} ${e.email} ${e.role} ${e.id}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 8));
  const currentPage = Math.min(page, pages);
  const rows = filtered.slice((currentPage - 1) * 8, currentPage * 8);
  const active = data.employees.filter((e) => e.status === "Active");
  return (
    <>
      <PageHeading
        title="People"
        description="Add employees, update details, and manage salaries."
      >
        <Button
          variant="outline"
          onClick={() =>
            downloadExcel("employees.xlsx", [
              [
                "Employee ID",
                "Name",
                "Email",
                "Role",
                "Department",
                "Location",
                "Joined",
                "Status",
                "Basic INR",
                "Allowance INR",
                "Deduction INR",
                ...customHeaders(data, "employee"),
              ],
              ...filtered.map((e) => [
                e.code ?? e.id,
                e.name,
                e.email,
                e.role,
                e.department,
                e.location,
                e.joined,
                e.status,
                e.salary,
                e.allowance,
                e.deduction,
                ...customColumns(data, "employee", e.customValues),
              ]),
            ])
          }
        >
          <Download size={16} />
          Export team
        </Button>
        <BulkImport
          title="Import employees"
          description="Add or update many employees at once from an Excel file. Employees are matched by employee number. Blank cells keep the current value, and new departments, job titles, and locations are created."
          templateName="employees-template.xlsx"
          template={employeeTemplate}
          modes={[
            { value: "add-update", label: "Update the existing employee" },
            { value: "add-only", label: "Skip it (add new employees only)" },
          ]}
          run={(d, table, mode) =>
            importEmployees(d, table, mode as "add-update" | "add-only")
          }
        />
        <Button onClick={() => setEdit("new")}>
          <Plus size={16} />
          Add employee
        </Button>
      </PageHeading>
      <div className="metrics-grid three-metrics">
        <Metric
          label="Active employees"
          value={active.length}
          detail="Current active employees"
          icon={<Users size={19} />}
        />
        <Metric
          label="Departments"
          value={new Set(active.map((e) => e.department)).size}
          detail="Teams in the company"
          icon={<BriefcaseBusiness size={19} />}
          tone="blue"
        />
        <Metric
          label="Work locations"
          value={new Set(active.map((e) => e.location)).size}
          detail="Office and remote locations"
          icon={<MapPin size={19} />}
          tone="green"
        />
      </div>
      <Panel
        title="Employee directory"
        description={`${filtered.length} employees found`}
      >
        <div className="table-toolbar">
          <SearchInput
            value={search}
            onChange={(s) => {
              setSearch(s);
              setPage(1);
            }}
          />
          <div className="filter-group">
            <FilterSelect
              label="Filter department"
              value={department}
              onChange={(v) => {
                setDepartment(v);
                setPage(1);
              }}
              options={["All departments", ...departments]}
            />
            <FilterSelect
              label="Filter employee status"
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
              options={["Active", "Archived", "All statuses"]}
            />
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((e, i) => (
              <TableRow key={e.id}>
                <TableCell>
                  <PlainButton className="text-left" onClick={() => setProfile(e)}>
                    <Person name={e.name} subtitle={e.role} index={i} />
                  </PlainButton>
                </TableCell>
                <TableCell>{e.department}</TableCell>
                <TableCell>
                  <span className="inline-icon">
                    <MapPin size={13} />
                    {e.location}
                  </span>
                </TableCell>
                <TableCell>{prettyDate(e.joined)}</TableCell>
                <TableCell>
                  <Status value={e.status} />
                </TableCell>
                <TableCell>
                  <div className="row-actions">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Edit ${e.name}`}
                      onClick={() => setEdit(e)}
                    >
                      <Pencil size={15} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Delete ${e.name}`}
                      onClick={() => setRemove(e)}
                    >
                      <Trash2 size={15} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`${e.status === "Active" ? "Archive" : "Restore"} ${e.name}`}
                      onClick={() => setArchive(e)}
                    >
                      {e.status === "Active" ? (
                        <Archive size={15} />
                      ) : (
                        <RotateCcw size={15} />
                      )}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!rows.length && <Empty title="No employees found" />}
        <div className="table-pagination">
          <span>
            Showing {filtered.length ? (currentPage - 1) * 8 + 1 : 0}–
            {Math.min(currentPage * 8, filtered.length)} of {filtered.length}{" "}
            employees
          </span>
          <div>
            <Button
              variant="outline"
              size="icon"
              disabled={currentPage === 1}
              aria-label="Previous page"
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={16} />
            </Button>
            <span>
              Page {currentPage} of {pages}
            </span>
            <Button
              variant="outline"
              size="icon"
              disabled={currentPage === pages}
              aria-label="Next page"
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>
      </Panel>
      <Modal
        open={edit !== null}
        onOpenChange={(open) => {
          if (!open) setEdit(null);
        }}
        title={edit === "new" ? "Add employee" : "Edit employee"}
        description="Enter employee details and monthly salary amounts."
      >
        {edit && (
          <EmployeeForm
            key={typeof edit === "string" ? edit : edit.id}
            employee={edit === "new" ? undefined : edit}
            close={() => setEdit(null)}
          />
        )}
      </Modal>
      <Modal
        open={profile !== null}
        onOpenChange={(open) => {
          if (!open) setProfile(null);
        }}
        title="Employee profile"
        description="Contact, job, and salary details."
      >
        {profile && (
          <>
            <div className="profile-heading">
              <Person
                name={profile.name}
                subtitle={`${profile.code ?? profile.id} · ${profile.role}`}
              />
              <Status value={profile.status} />
            </div>
            <div className="profile-details">
              <p>
                <Mail size={16} />
                {profile.email}
              </p>
              <p>
                <BriefcaseBusiness size={16} />
                {profile.department}
              </p>
              <p>
                <MapPin size={16} />
                {profile.location}
              </p>
              <p>Joined {prettyDate(profile.joined)}</p>
            </div>
            <CustomValues scope="employee" values={profile.customValues} />
            <div className="salary-breakdown">
              <div>
                <span>Monthly basic</span>
                <strong>{money(profile.salary)}</strong>
              </div>
              <div>
                <span>Allowances</span>
                <strong>{money(profile.allowance)}</strong>
              </div>
              <div>
                <span>Deductions</span>
                <strong>− {money(profile.deduction)}</strong>
              </div>
              <div className="salary-net">
                <span>Monthly net pay</span>
                <strong>
                  {money(
                    profile.salary + profile.allowance - profile.deduction,
                  )}
                </strong>
              </div>
            </div>
            <Button
              onClick={() => {
                setEdit(profile);
                setProfile(null);
              }}
            >
              <Pencil size={15} />
              Edit profile
            </Button>
          </>
        )}
      </Modal>
      <Modal
        open={archive !== null}
        onOpenChange={(open) => {
          if (!open) setArchive(null);
        }}
        title={
          archive?.status === "Active"
            ? "Archive employee?"
            : "Restore employee?"
        }
        description={
          archive?.status === "Active"
            ? "Archived employees are excluded from new payroll drafts. Existing records and payslips are kept."
            : "This employee will be included in new payroll drafts."
        }
      >
        <p>{archive?.name}</p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setArchive(null)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (
                !update((d) => ({
                  ...d,
                  employees: d.employees.map((e) =>
                    e.id === archive?.id
                      ? {
                        ...e,
                        status: e.status === "Active" ? "Archived" : "Active",
                        lastDay:
                          e.status === "Active"
                            ? e.joined > today()
                              ? ""
                              : e.lastDay && e.lastDay < today()
                                ? e.lastDay
                                : today()
                            : "",
                      }
                      : e,
                  ),
                }))
              )
                return;
              setArchive(null);
              toast.success("Employee status updated.");
            }}
          >
            Confirm
          </Button>
        </div>
      </Modal>
      <Modal
        open={!!remove}
        onOpenChange={(v) => !v && setRemove(null)}
        title="Delete employee?"
        description="This permanently removes the employee, attendance, leave requests, documents, loans, and draft payroll rows. Finalized payslips keep their saved details."
      >
        <p className="font-medium">{remove?.name}</p>
        <p className="muted text-sm">
          {data.attendance.filter((a) => a.employeeId === remove?.id).length}{" "}
          attendance entries ·{" "}
          {data.leaves.filter((l) => l.employeeId === remove?.id).length} leave
          requests ·{" "}
          {(data.documents ?? []).filter((d) => d.employeeId === remove?.id).length}{" "}
          documents ·{" "}
          {(data.loans ?? []).filter((l) => l.employeeId === remove?.id).length}{" "}
          loans ·{" "}
          {
            data.payrolls.filter(
              (p) =>
                p.status === "Draft" &&
                p.rows.some((r) => r.employeeId === remove?.id),
            ).length
          }{" "}
          draft payroll rows
        </p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (remove && update((d) => deleteEmployee(d, remove.id))) {
                setRemove(null);
                toast.success("Employee deleted.");
              }
            }}
          >
            Delete employee
          </Button>
        </div>
      </Modal>
    </>
  );
}

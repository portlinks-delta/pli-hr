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
import {
  PageHeading,
  Panel,
  Person,
  Status,
  SearchInput,
  FilterSelect,
  Modal,
  Field,
  DatePicker,
  Empty,
  Metric,
} from "./shared";
import {
  departments,
  downloadCSV,
  money,
  prettyDate,
  today,
  type Employee,
} from "@/lib/hr";

function EmployeeForm({
  employee,
  close,
}: {
  employee?: Employee;
  close: () => void;
}) {
  const { data, update } = useHR();
  const [form, setForm] = useState<Employee>(
    employee ?? {
      id: "",
      name: "",
      email: "",
      role: "",
      department: departments[0],
      location: "Bengaluru",
      joined: today(),
      salary: 50000,
      allowance: data.settings.allowance,
      deduction: data.settings.deduction,
      status: "Active",
    },
  );
  const [error, setError] = useState("");
  function save(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.role.trim() || !form.location.trim())
      return setError("Name, role, and location are required.");
    if (
      data.employees.some(
        (e) =>
          e.id !== form.id &&
          e.email.toLowerCase() === form.email.trim().toLowerCase(),
      )
    )
      return setError("An employee with this email already exists.");
    if (
      [form.salary, form.allowance, form.deduction].some(
        (n) => !Number.isFinite(n) || n < 0,
      ) ||
      form.deduction > form.salary + form.allowance
    )
      return setError(
        "Enter nonnegative amounts. Deductions cannot exceed total earnings.",
      );
    const saved = {
      ...form,
      name: form.name.trim(),
      email: form.email.trim(),
      role: form.role.trim(),
      id: form.id || `EMP-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    };
    update((d) => ({
      ...d,
      employees: employee
        ? d.employees.map((e) => (e.id === employee.id ? saved : e))
        : [...d.employees, saved],
    }));
    toast.success(employee ? "Employee details updated." : "Employee added.");
    close();
  }
  const text = (
    key: "name" | "email" | "role" | "location",
    label: string,
    type = "text",
  ) => (
    <Field label={label}>
      <Input
        aria-label={label}
        required
        type={type}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </Field>
  );
  return (
    <form onSubmit={save} className="form-stack">
      <div className="form-grid">
        {text("name", "Full name")}
        {text("email", "Work email", "email")}
        {text("role", "Job title")}
        <Field label="Department">
          <FilterSelect
            label="Department"
            value={form.department}
            onChange={(department) => setForm({ ...form, department })}
            options={departments}
          />
        </Field>
        {text("location", "Location")}
        <Field label="Joining date">
          <DatePicker
            label="Joining date"
            value={form.joined}
            onChange={(joined) => setForm({ ...form, joined })}
          />
        </Field>
      </div>
      <div className="form-divider">
        <span>MONTHLY SALARY · INR</span>
      </div>
      <div className="form-grid three">
        {(["salary", "allowance", "deduction"] as const).map((key, i) => (
          <Field
            key={key}
            label={["Basic salary", "Allowances", "Deductions"][i]}
          >
            <Input
              aria-label={["Basic salary", "Allowances", "Deductions"][i]}
              required
              type="number"
              min="0"
              step="1"
              value={form[key]}
              onChange={(e) =>
                setForm({ ...form, [key]: Number(e.target.value) })
              }
            />
          </Field>
        ))}
      </div>
      <div className="info-strip">
        Estimated monthly net pay
        <strong>{money(form.salary + form.allowance - form.deduction)}</strong>
      </div>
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
          {employee ? "Save changes" : "Add employee"}
        </Button>
      </div>
    </form>
  );
}
export function Employees() {
  const { data, update } = useHR();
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
        title="Employees"
        description="Add employees, update details, and manage salaries."
      >
        <Button
          variant="outline"
          onClick={() =>
            downloadCSV("employees.csv", [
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
              ],
              ...filtered.map((e) => [
                e.id,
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
              ]),
            ])
          }
        >
          <Download size={16} />
          Export team
        </Button>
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
                  <button className="text-left" onClick={() => setProfile(e)}>
                    <Person name={e.name} subtitle={e.role} index={i} />
                  </button>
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
                subtitle={`${profile.id} · ${profile.role}`}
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
              update((d) => ({
                ...d,
                employees: d.employees.map((e) =>
                  e.id === archive?.id
                    ? {
                        ...e,
                        status: e.status === "Active" ? "Archived" : "Active",
                      }
                    : e,
                ),
              }));
              setArchive(null);
              toast.success("Employee status updated.");
            }}
          >
            Confirm
          </Button>
        </div>
      </Modal>
    </>
  );
}

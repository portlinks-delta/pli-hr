"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHR } from "./provider";
import { RequestedBy, useActor } from "./preview";
import { Field, FilterSelect, DatePicker } from "./shared";
import { CustomInputs } from "./custom-inputs";
import { CheckField } from "./configuration";
import {
  currentCustomValues,
  employeeError,
  EMPLOYMENT_TYPES,
  fillFromCtc,
  gateSalaryChanges,
  workflowFor,
  listName,
  money,
  today,
  type Employee,
  type EmployeeDraft,
  type EmploymentType,
  type HRData,
  type SetupKind,
} from "@/lib/hr";

/** A draft may be older than the current setup, so drop what no longer exists. */
function openDraft(data: HRData, { employee: e }: EmployeeDraft): Employee {
  const listed = (kind: SetupKind, id?: string) =>
    data.lists[kind].some((i) => i.id === id && i.active) ? id : "";
  return {
    ...structuredClone(e),
    departmentId: listed("departments", e.departmentId),
    roleId: listed("roles", e.roleId),
    locationId: listed("locations", e.locationId),
    customValues: currentCustomValues(data, "employee", e.customValues),
    componentValues: Object.fromEntries(
      Object.entries(e.componentValues ?? {}).filter(([id]) =>
        data.config.payroll.items.some((i) => i.id === id),
      ),
    ),
  };
}

export function EmployeeForm({
  employee,
  draft,
  close,
}: {
  draft?: EmployeeDraft;
  employee?: Employee;
  close: () => void;
}) {
  const { data, update } = useHR();
  const actor = useActor();
  const needsApproval = !!employee && !!workflowFor(data, "salary-revision");
  const nextNumber =
    Math.max(
      0,
      ...[
        ...data.employees,
        ...(data.employeeDrafts ?? []).map((d) => d.employee),
      ].map((e) =>
        /^EMP-\d+$/.test(e.code ?? "") ? Number(e.code!.slice(4)) : 0,
      ),
    ) + 1;
  const [form, setForm] = useState<Employee>(() =>
    employee
      ? structuredClone(employee)
      : draft
        ? openDraft(data, draft)
        : {
          id: crypto.randomUUID(),
          code: `EMP-${String(nextNumber).padStart(3, "0")}`,
          name: "",
          email: "",
          phone: "",
          role: "",
          department: "",
          location: "",
          departmentId: data.lists.departments.find((i) => i.active)?.id ?? "",
          roleId: data.lists.roles.find((i) => i.active)?.id ?? "",
          locationId: data.lists.locations.find((i) => i.active)?.id ?? "",
          joined: today(),
          lastDay: "",
          status: "Active",
          salary: 50000,
          allowance: 0,
          deduction: 0,
          customValues: {},
          componentValues: Object.fromEntries(
            data.config.payroll.items
              .filter((c) => c.active && !c.fromCtc)
              .map((c) => [c.id, c.value]),
          ),
        },
  );
  const [error, setError] = useState("");
  const total = (kind: "earning" | "deduction") =>
    data.config.payroll.items
      .filter(
        (c) =>
          c.active &&
          c.kind === kind &&
          Object.hasOwn(form.componentValues ?? {}, c.id),
      )
      .reduce(
        (s, c) =>
          s +
          (c.method === "percent"
            ? (form.salary * form.componentValues![c.id]) / 100
            : form.componentValues![c.id]),
        0,
      );
  function submit(e: FormEvent) {
    e.preventDefault();
    const clean = {
      ...form,
      name: form.name.trim(),
      code: form.code?.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone?.trim(),
      role: listName(data, "roles", form.roleId),
      department: listName(data, "departments", form.departmentId),
      location: listName(data, "locations", form.locationId),
      allowance: Math.round(total("earning")),
      deduction: Math.round(total("deduction")),
    };
    let sent = false;
    const message = employeeError(data, clean);
    if (message) return setError(message);
    if (clean.deduction > clean.salary + clean.allowance)
      return setError("Monthly deductions cannot exceed monthly earnings.");
    if (
      update((d) => {
        const message = employeeError(d, clean);
        if (message) throw new Error(message);
        if (employee && !d.employees.some((e) => e.id === employee.id))
          throw new Error("This employee no longer exists.");
        const next = {
          ...d,
          employees: employee
            ? d.employees.map((e) => (e.id === clean.id ? clean : e))
            : [...d.employees, clean],
          ...(draft && {
            employeeDrafts: d.employeeDrafts?.filter((x) => x.id !== draft.id),
          }),
        };
        const gated = gateSalaryChanges(d, next, actor?.id ?? "");
        sent = gated !== next;
        return gated;
      })
    ) {
      toast.success(
        sent
          ? "Details saved. The salary change was sent for approval."
          : employee
            ? "Employee details updated."
            : "Employee added.",
      );
      close();
    }
  }
  function saveDraft() {
    if (!form.name.trim() && !form.email.trim())
      return setError("Enter a name or email so you can find this draft again.");
    const id = draft?.id ?? crypto.randomUUID();
    if (
      update((d) => ({
        ...d,
        employeeDrafts: [
          { id, savedOn: today(), employee: form },
          ...(d.employeeDrafts ?? []).filter((x) => x.id !== id),
        ],
      }))
    ) {
      toast.success("Draft saved. Find it in the Drafts tab.");
      close();
    }
  }
  function applyCtc() {
    try {
      const filled = fillFromCtc(data, form.ctc ?? 0, form.componentValues);
      setForm({ ...form, ...filled });
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const yearly = Math.round(form.salary + total("earning")) * 12;
  function list(
    kind: SetupKind,
    key: "departmentId" | "roleId" | "locationId",
    label: string,
  ) {
    const options = data.lists[kind].filter(
      (i) => i.active || i.id === form[key],
    );
    return (
      <Field label={label}>
        <FilterSelect
          label={label}
          value={form[key] ?? ""}
          onChange={(id) => setForm({ ...form, [key]: id })}
          options={[
            { value: "", label: `Choose ${label.toLowerCase()}` },
            ...options.map((i) => ({
              value: i.id,
              label: `${i.name}${i.active ? "" : " (inactive)"}`,
            })),
          ]}
        />
      </Field>
    );
  }
  return (
    <form onSubmit={submit} className="form-stack">
      <div className="form-grid">
        <Field label="Employee number">
          <Input
            aria-label="Employee number"
            required
            maxLength={40}
            value={form.code ?? ""}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
          />
        </Field>
        <Field label="Full name">
          <Input
            aria-label="Full name"
            required
            maxLength={150}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>
        <Field label="Work email">
          <Input
            aria-label="Work email"
            required
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </Field>
        <Field label="Phone">
          <Input
            aria-label="Phone"
            type="tel"
            value={form.phone ?? ""}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </Field>
        {list("departments", "departmentId", "Department")}
        {list("roles", "roleId", "Job title")}
        {list("locations", "locationId", "Location")}
        <Field label="Employment type">
          <FilterSelect
            label="Employment type"
            value={form.employmentType ?? "Full-time"}
            onChange={(v) =>
              setForm({ ...form, employmentType: v as EmploymentType })
            }
            options={[...EMPLOYMENT_TYPES]}
          />
        </Field>
        <Field label="Joining date">
          <DatePicker
            label="Joining date"
            value={form.joined}
            onChange={(joined) => setForm({ ...form, joined })}
          />
        </Field>
        <Field label="Last working date (optional)">
          <DatePicker
            clearable
            label="Last working date"
            value={form.lastDay ?? ""}
            onChange={(lastDay) => setForm({ ...form, lastDay })}
          />
        </Field>
      </div>
      <Link className="text-link" href="/settings?tab=organization&sub=departments">
        Manage departments, job titles, and locations
      </Link>
      <div className="form-divider">
        <span>MONTHLY SALARY · INR</span>
      </div>
      <Field label="Annual CTC (optional)">
        <div className="flex flex-wrap gap-2">
          <Input
            className="min-w-0 flex-1"
            aria-label="Annual CTC"
            type="number"
            min="0"
            step="any"
            value={form.ctc ?? ""}
            onChange={(e) => {
              const { ctc: _ctc, ...rest } = form;
              setForm(
                e.target.value
                  ? { ...rest, ctc: Number(e.target.value) }
                  : rest,
              );
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={!form.ctc || !data.config.salaryStructure}
            onClick={applyCtc}
          >
            Fill from CTC
          </Button>
        </div>
        <p className="muted text-sm">
          {!data.config.salaryStructure ? (
            <>
              To split a CTC automatically, first save the{" "}
              <Link className="text-link" href="/settings?tab=payroll">
                CTC structure
              </Link>
              .
            </>
          ) : form.ctc && Math.abs(yearly - form.ctc) > 12 ? (
            `Earnings below come to ${money(yearly)} a year, not this CTC. Fill from CTC replaces them.`
          ) : (
            "Fills the earnings below, which you can still edit. Deductions are kept."
          )}
        </p>
      </Field>
      <Field label="Basic salary">
        <Input
          aria-label="Basic salary"
          required
          type="number"
          min="0"
          step="1"
          value={form.salary}
          onChange={(e) => setForm({ ...form, salary: Number(e.target.value) })}
        />
      </Field>
      <div className="employee-salary-items">
        {data.config.payroll.items
          .filter(
            (c) => c.active || Object.hasOwn(form.componentValues ?? {}, c.id),
          )
          .map((item) => {
            const assigned = Object.hasOwn(form.componentValues ?? {}, item.id);
            return (
              <div className="employee-salary-item" key={item.id}>
                <CheckField
                  label={`${item.name}${item.active ? "" : " (inactive)"}`}
                  checked={assigned}
                  onChange={(checked) =>
                    setForm((f) => ({
                      ...f,
                      componentValues: checked
                        ? { ...f.componentValues, [item.id]: item.value }
                        : Object.fromEntries(
                            Object.entries(f.componentValues ?? {}).filter(
                              ([id]) => id !== item.id,
                            ),
                          ),
                    }))
                  }
                />
                <div>
                  <span className="muted text-sm">
                    {item.kind === "earning" ? "Earning" : "Deduction"} ·{" "}
                    {item.method === "percent" ? "% of basic" : "INR / month"}
                  </span>
                  <Input
                    aria-label={`${item.name} value`}
                    disabled={!assigned}
                    type="number"
                    min="0"
                    step="any"
                    value={form.componentValues?.[item.id] ?? ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        componentValues: {
                          ...form.componentValues,
                          [item.id]: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
              </div>
            );
          })}
      </div>
      <div className="info-strip">
        <span>Estimated monthly net pay</span>
        <strong>
          {money(form.salary + total("earning") - total("deduction"))}
        </strong>
      </div>
      <CustomInputs
        scope="employee"
        values={form.customValues}
        onChange={(customValues) => setForm({ ...form, customValues })}
      />
      {needsApproval && (
        <>
          <RequestedBy />
          <p className="muted text-sm">
            Salary changes need approval. Other details are saved right away.
          </p>
        </>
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
        {!employee && (
          <Button type="button" variant="outline" onClick={saveDraft}>
            Save as draft
          </Button>
        )}
        <Button type="submit">
          {employee ? "Save changes" : "Add employee"}
        </Button>
      </div>
    </form>
  );
}

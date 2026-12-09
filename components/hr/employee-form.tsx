"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHR } from "./provider";
import { Field, FilterSelect, DatePicker } from "./shared";
import { CustomInputs } from "./custom-inputs";
import { CheckField } from "./configuration";
import {
  employeeError,
  listName,
  money,
  today,
  type Employee,
  type SetupKind,
} from "@/lib/hr";

export function EmployeeForm({
  employee,
  close,
}: {
  employee?: Employee;
  close: () => void;
}) {
  const { data, update } = useHR();
  const nextNumber =
    Math.max(
      0,
      ...data.employees.map((e) =>
        /^EMP-\d+$/.test(e.code ?? "") ? Number(e.code!.slice(4)) : 0,
      ),
    ) + 1;
  const [form, setForm] = useState<Employee>(() =>
    employee
      ? structuredClone(employee)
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
              .filter((c) => c.active)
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
        return {
          ...d,
          employees: employee
            ? d.employees.map((e) => (e.id === clean.id ? clean : e))
            : [...d.employees, clean],
        };
      })
    ) {
      toast.success(employee ? "Employee details updated." : "Employee added.");
      close();
    }
  }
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
        <Field label="Joining date">
          <DatePicker
            label="Joining date"
            value={form.joined}
            onChange={(joined) => setForm({ ...form, joined })}
          />
        </Field>
        <Field label="Last working date (optional)">
          <Input
            aria-label="Last working date"
            type="date"
            value={form.lastDay ?? ""}
            onChange={(e) => setForm({ ...form, lastDay: e.target.value })}
          />
        </Field>
      </div>
      <Link className="text-link" href="/configuration?section=departments">
        Manage departments, job titles, and locations
      </Link>
      <div className="form-divider">
        <span>MONTHLY SALARY · INR</span>
      </div>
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

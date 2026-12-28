"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Plus, Pencil, Trash2, Power, Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useHR } from "./provider";
import { Panel, Field, FilterSelect, Modal, Status, Empty } from "./shared";
import {
  type CustomField,
  type SetupItem,
  type SetupKind,
  TAXABLE,
  type SalaryItem,
  type Taxable,
  type LeaveType,
} from "@/lib/hr";

export function CheckField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <Label className="check-field">
      <Checkbox
        aria-label={label}
        checked={checked}
        onCheckedChange={(v) => onChange(v)}
      />
      <span>{label}</span>
    </Label>
  );
}

export function SetupLists({ fixedKind }: { fixedKind?: SetupKind } = {}) {
  const { data, update } = useHR();
  const [choice, setKind] = useState<SetupKind>("departments");
  const kind = fixedKind ?? choice;
  const [edit, setEdit] = useState<SetupItem | null>(null);
  const [remove, setRemove] = useState<SetupItem | null>(null);
  const label = {
    departments: "Department",
    roles: "Job title",
    locations: "Location",
  }[kind];
  const employeeKey = {
    departments: "departmentId",
    roles: "roleId",
    locations: "locationId",
  }[kind] as "departmentId" | "roleId" | "locationId";
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!edit?.name.trim()) return;
    const item = { ...edit, name: edit.name.trim() };
    if (
      update((d) => ({
        ...d,
        lists: {
          ...d.lists,
          [kind]: d.lists[kind].some((i) => i.id === item.id)
            ? d.lists[kind].map((i) => (i.id === item.id ? item : i))
            : [...d.lists[kind], item],
        },
      }))
    ) {
      setEdit(null);
      toast.success(`${label} saved.`);
    }
  }
  return (
    <>
      <Panel
        title="Setup lists"
        description="Manage the options used in employee forms and filters."
        action={
          <Button
            onClick={() =>
              setEdit({ id: crypto.randomUUID(), name: "", active: true })
            }
          >
            <Plus size={16} />
            Add {label.toLowerCase()}
          </Button>
        }
      >
        <div className="settings-form">
          {!fixedKind && (
            <FilterSelect
              label="Setup list"
              value={kind}
              onChange={(v) => setKind(v as SetupKind)}
              options={[
                { value: "departments", label: "Departments" },
                { value: "roles", label: "Job titles" },
                { value: "locations", label: "Locations" },
              ]}
            />
          )}
          <div className="config-records">
            {data.lists[kind].map((item) => {
              const count = data.employees.filter(
                (e) => e[employeeKey] === item.id,
              ).length;
              return (
                <div className="config-record" key={item.id}>
                  <div>
                    <strong>{item.name}</strong>
                    <p>{count} employees assigned</p>
                  </div>
                  <Status value={item.active ? "Active" : "Inactive"} />
                  <div className="row-actions">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${item.name}`}
                      onClick={() => setEdit(item)}
                    >
                      <Pencil size={16} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`${item.active ? "Deactivate" : "Activate"} ${item.name}`}
                      onClick={() => {
                        if (
                          update((d) => ({
                            ...d,
                            lists: {
                              ...d.lists,
                              [kind]: d.lists[kind].map((i) =>
                                i.id === item.id
                                  ? { ...i, active: !i.active }
                                  : i,
                              ),
                            },
                          }))
                        )
                          toast.success("Status updated.");
                      }}
                    >
                      <Power size={16} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${item.name}`}
                      onClick={() => setRemove(item)}
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                </div>
              );
            })}
            {!data.lists[kind].length && (
              <Empty
                title={`No ${kind === "roles" ? "job titles" : kind} yet`}
              />
            )}
          </div>
        </div>
      </Panel>
      <Modal
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title={`Edit ${label.toLowerCase()}`}
        description="Changes appear in employee forms and reports."
      >
        {edit && (
          <form onSubmit={submit} className="form-stack">
            <Field label={`${label} name`}>
              <Input
                aria-label={`${label} name`}
                required
                maxLength={100}
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </Field>
            <CheckField
              label="Active"
              checked={edit.active}
              onChange={(active) => setEdit({ ...edit, active })}
            />
            <div className="form-actions">
              <Button variant="outline" onClick={() => setEdit(null)}>
                Cancel
              </Button>
              <Button type="submit">Save {label.toLowerCase()}</Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!remove}
        onOpenChange={(v) => !v && setRemove(null)}
        title={`Delete ${label.toLowerCase()}?`}
        description="Assigned entries must be reassigned before deletion. You can deactivate an entry instead."
      >
        <p>{remove?.name}</p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (data.employees.some((e) => e[employeeKey] === remove?.id))
                return toast.error(
                  "Reassign the employees first, or deactivate this entry.",
                );
              if (
                update((d) => ({
                  ...d,
                  lists: {
                    ...d.lists,
                    [kind]: d.lists[kind].filter((i) => i.id !== remove?.id),
                  },
                }))
              ) {
                setRemove(null);
                toast.success("Entry deleted.");
              }
            }}
          >
            Delete entry
          </Button>
        </div>
      </Modal>
    </>
  );
}

export function SalaryItems() {
  const { data, update } = useHR();
  const [edit, setEdit] = useState<SalaryItem | null>(null);
  const [remove, setRemove] = useState<SalaryItem | null>(null);
  function save(e: FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const old = data.config.payroll.items.find((i) => i.id === edit.id);
    if (
      old &&
      (old.kind !== edit.kind || old.method !== edit.method) &&
      data.employees.some((e) => e.componentValues?.[edit.id] !== undefined)
    )
      return toast.error(
        "This item is assigned to employees. Keep its calculation type, or create a new item.",
      );
    if (
      update((d) => ({
        ...d,
        config: {
          ...d.config,
          payroll: {
            ...d.config.payroll,
            items: old
              ? d.config.payroll.items.map((i) =>
                  i.id === edit.id ? { ...edit, name: edit.name.trim() } : i,
                )
              : [
                  ...d.config.payroll.items,
                  { ...edit, name: edit.name.trim() },
                ],
          },
        },
      }))
    ) {
      setEdit(null);
      toast.success(
        "Salary item saved. Recalculate affected payroll drafts to apply it.",
      );
    }
  }
  return (
    <>
      <Panel
        title="Earnings and deductions"
        description="Basic salary, bonus, and overtime are built in. Add other monthly salary items below."
        action={
          <Button
            onClick={() =>
              setEdit({
                id: crypto.randomUUID(),
                name: "",
                kind: "earning",
                method: "fixed",
                value: 0,
                active: true,
              })
            }
          >
            <Plus size={16} />
            Add salary item
          </Button>
        }
      >
        <div className="settings-form config-records">
          {data.config.payroll.items.map((item) => (
            <div className="config-record" key={item.id}>
              <div>
                <strong>{item.name}</strong>
                <p>
                  {item.kind === "earning" ? "Earning" : "Deduction"} ·{" "}
                  {item.method === "percent"
                    ? `${item.value}% of basic`
                    : `₹${item.value} monthly default`}
                  {item.kind === "earning" &&
                    item.taxable &&
                    ` · Taxable: ${item.taxable}`}
                </p>
              </div>
              <Status value={item.active ? "Active" : "Inactive"} />
              <div className="row-actions">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${item.name}`}
                  onClick={() => setEdit(item)}
                >
                  <Pencil size={16} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`${item.active ? "Deactivate" : "Activate"} ${item.name}`}
                  onClick={() => {
                    if (
                      update((d) => ({
                        ...d,
                        config: {
                          ...d.config,
                          payroll: {
                            ...d.config.payroll,
                            items: d.config.payroll.items.map((i) =>
                              i.id === item.id
                                ? { ...i, active: !i.active }
                                : i,
                            ),
                          },
                        },
                      }))
                    )
                      toast.success("Salary item status updated.");
                  }}
                >
                  <Power size={16} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${item.name}`}
                  onClick={() => setRemove(item)}
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Panel>
      <Modal
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title="Salary item"
        description="Fixed earnings are prorated using attendance. Percentage deductions use earned basic salary."
      >
        {edit && (
          <form className="form-stack" onSubmit={save}>
            <Field label="Item name">
              <Input
                aria-label="Item name"
                required
                value={edit.name}
                maxLength={100}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </Field>
            <div className="form-grid vertical">
              <Field label="Item category">
                <FilterSelect
                  label="Item category"
                  value={edit.kind}
                  onChange={(kind) =>
                    setEdit({ ...edit, kind: kind as SalaryItem["kind"] })
                  }
                  options={[
                    { value: "earning", label: "Earning" },
                    { value: "deduction", label: "Deduction" },
                  ]}
                />
              </Field>
              <Field label="Calculation">
                <FilterSelect
                  label="Item calculation"
                  value={edit.method}
                  onChange={(method) =>
                    setEdit({ ...edit, method: method as SalaryItem["method"] })
                  }
                  options={[
                    { value: "fixed", label: "Fixed amount (INR)" },
                    { value: "percent", label: "Percentage of basic" },
                  ]}
                />
              </Field>
            </div>
            <Field
              label={
                edit.method === "percent"
                  ? "Default percentage"
                  : "Default amount (INR)"
              }
            >
              <Input
                aria-label="Default item value"
                required
                type="number"
                min="0"
                step="any"
                value={edit.value}
                onChange={(e) =>
                  setEdit({ ...edit, value: Number(e.target.value) })
                }
              />
            </Field>
            {edit.kind === "earning" && (
              <Field label="Taxable">
                <FilterSelect
                  label="Taxable"
                  value={edit.taxable ?? "Yes"}
                  onChange={(v) => setEdit({ ...edit, taxable: v as Taxable })}
                  options={TAXABLE}
                />
                <p className="muted text-sm">
                  A label for your records. PLI does not calculate tax.
                </p>
              </Field>
            )}
            <CheckField
              label="Active"
              checked={edit.active}
              onChange={(active) => setEdit({ ...edit, active })}
            />
            <div className="form-actions">
              <Button variant="outline" onClick={() => setEdit(null)}>
                Cancel
              </Button>
              <Button type="submit">Save salary item</Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!remove}
        onOpenChange={(v) => !v && setRemove(null)}
        title="Delete salary item?"
        description="Items assigned to employees must be deactivated instead. Saved payroll history is retained."
      >
        <p>{remove?.name}</p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (
                data.employees.some(
                  (e) => e.componentValues?.[remove!.id] !== undefined,
                )
              )
                return toast.error(
                  "This item is assigned to employees. Deactivate it instead, or remove the assignments in employee forms.",
                );
              if (
                update((d) => ({
                  ...d,
                  config: {
                    ...d.config,
                    payroll: {
                      ...d.config.payroll,
                      items: d.config.payroll.items.filter(
                        (i) => i.id !== remove?.id,
                      ),
                    },
                  },
                }))
              ) {
                setRemove(null);
                toast.success("Salary item deleted.");
              }
            }}
          >
            Delete item
          </Button>
        </div>
      </Modal>
    </>
  );
}

export function LeaveTypes() {
  const { data, update } = useHR();
  const [edit, setEdit] = useState<LeaveType | null>(null);
  const [remove, setRemove] = useState<LeaveType | null>(null);
  function save(e: FormEvent) {
    e.preventDefault();
    if (!edit) return;
    if (
      update((d) => ({
        ...d,
        config: {
          ...d.config,
          attendance: {
            ...d.config.attendance,
            leaveTypes: d.config.attendance.leaveTypes.some(
              (t) => t.id === edit.id,
            )
              ? d.config.attendance.leaveTypes.map((t) =>
                  t.id === edit.id ? { ...edit, name: edit.name.trim() } : t,
                )
              : [
                  ...d.config.attendance.leaveTypes,
                  { ...edit, name: edit.name.trim() },
                ],
          },
        },
      }))
    ) {
      setEdit(null);
      toast.success("Leave type saved.");
    }
  }
  return (
    <>
      <Panel
        title="Leave types"
        description="Paid leave uses the annual allowance. Unpaid leave reduces payroll and does not use that allowance."
        action={
          <Button
            onClick={() =>
              setEdit({
                id: crypto.randomUUID(),
                name: "",
                paid: true,
                active: true,
              })
            }
          >
            <Plus size={16} />
            Add leave type
          </Button>
        }
      >
        <div className="settings-form config-records">
          {data.config.attendance.leaveTypes.map((t) => (
            <div className="config-record" key={t.id}>
              <div>
                <strong>{t.name}</strong>
                <p>{t.paid ? "Paid" : "Unpaid"} leave</p>
              </div>
              <Status value={t.active ? "Active" : "Inactive"} />
              <div className="row-actions">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${t.name} leave type`}
                  onClick={() => setEdit(t)}
                >
                  <Pencil size={16} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${t.name} leave type`}
                  onClick={() => setRemove(t)}
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Panel>
      <Modal
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title="Leave type"
        description="Choose whether this leave type is paid."
      >
        {edit && (
          <form className="form-stack" onSubmit={save}>
            <Field label="Leave type name">
              <Input
                aria-label="Leave type name"
                required
                maxLength={100}
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </Field>
            <CheckField
              label="Paid leave"
              checked={edit.paid}
              onChange={(paid) => setEdit({ ...edit, paid })}
            />
            <CheckField
              label="Active"
              checked={edit.active}
              onChange={(active) => setEdit({ ...edit, active })}
            />
            <div className="form-actions">
              <Button variant="outline" onClick={() => setEdit(null)}>
                Cancel
              </Button>
              <Button type="submit">Save leave type</Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!remove}
        onOpenChange={(v) => !v && setRemove(null)}
        title="Delete leave type?"
        description="Types used by requests must be deactivated instead."
      >
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (data.leaves.some((l) => l.typeId === remove?.id))
                return toast.error(
                  "This leave type has requests. Edit it and turn off Active instead.",
                );
              if (
                update((d) => ({
                  ...d,
                  config: {
                    ...d.config,
                    attendance: {
                      ...d.config.attendance,
                      leaveTypes: d.config.attendance.leaveTypes.filter(
                        (t) => t.id !== remove?.id,
                      ),
                    },
                  },
                }))
              ) {
                setRemove(null);
                toast.success("Leave type deleted.");
              }
            }}
          >
            Delete leave type
          </Button>
        </div>
      </Modal>
    </>
  );
}

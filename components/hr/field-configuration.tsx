"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Plus,
  Pencil,
  Trash2,
  Power,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHR } from "./provider";
import { CheckField } from "./configuration";
import { Panel, Modal, Field, FilterSelect, Status, Empty } from "./shared";
import {
  customFieldUsage,
  deleteCustomField,
  dropdownOptionUsage,
  type CustomField,
  type DropdownList,
  type DropdownOption,
  type FieldScope,
} from "@/lib/hr";

const areas = [
  { value: "employee", label: "Employee profiles" },
  { value: "attendance", label: "Attendance records" },
  { value: "payroll", label: "Employee payroll entries" },
];

export function CustomFieldsPanel({
  area = "employee",
}: {
  area?: FieldScope;
}) {
  const { data, update } = useHR();
  const [scope, setScope] = useState<FieldScope>(area);
  const [edit, setEdit] = useState<CustomField | null>(null);
  const [remove, setRemove] = useState<CustomField | null>(null);
  function save(e: FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const old = data.customFields.find((f) => f.id === edit.id);
    if (
      old &&
      customFieldUsage(data, old.id) &&
      (old.type !== edit.type ||
        old.scope !== edit.scope ||
        old.listId !== edit.listId)
    )
      return toast.error(
        "This field has saved values. Keep its area, type, and dropdown list, or delete the field first.",
      );
    if (
      edit.type === "dropdown" &&
      !data.dropdownLists.some(
        (l) => l.id === edit.listId && l.options.length > 0,
      )
    )
      return toast.error("Choose a dropdown list with at least one option.");
    const field = {
      ...edit,
      label: edit.label.trim(),
      listId: edit.type === "dropdown" ? edit.listId : undefined,
    };
    if (
      update((d) => {
        const changedShape = old && (old.scope !== field.scope || old.type !== field.type || old.listId !== field.listId);
        const base = changedShape ? deleteCustomField(d, field.id) : d;
        return { ...base, customFields: base.customFields.some(f => f.id === field.id) ? base.customFields.map(f => f.id === field.id ? field : f) : [...base.customFields, field] };
      })
    ) {
      setEdit(null);
      setScope(field.scope);
      toast.success("Custom field saved.");
    }
  }
  return (
    <>
      <Panel
        title="Custom fields"
        description="Add extra details to employee profiles, daily attendance, or an employee’s payroll entry."
        action={
          <Button
            onClick={() =>
              setEdit({
                id: crypto.randomUUID(),
                label: "",
                scope,
                type: "text",
                required: false,
              })
            }
          >
            <Plus size={16} />
            Add field
          </Button>
        }
      >
        <div className="settings-form">
          <FilterSelect
            label="Custom field area"
            value={scope}
            onChange={(v) => setScope(v as FieldScope)}
            options={areas}
          />
          <div className="config-records">
            {data.customFields
              .filter((f) => f.scope === scope)
              .map((f) => (
                <div className="config-record" key={f.id}>
                  <div>
                    <strong>{f.label}</strong>
                    <p>
                      {f.type} · {f.required ? "Required" : "Optional"}
                      {f.listId
                        ? ` · ${data.dropdownLists.find((l) => l.id === f.listId)?.name}`
                        : ""}
                    </p>
                  </div>
                  <div className="row-actions">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit field ${f.label}`}
                      onClick={() => setEdit(f)}
                    >
                      <Pencil size={16} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete field ${f.label}`}
                      onClick={() => setRemove(f)}
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                </div>
              ))}
            {!data.customFields.some((f) => f.scope === scope) && (
              <Empty
                title="No extra fields for this area"
                description="Add a field, then it will appear in the relevant forms."
              />
            )}
          </div>
        </div>
      </Panel>
      <Modal
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title="Custom field"
        description="Extra fields store information. Use payroll earnings and deductions for pay calculations."
      >
        {edit && (
          <form className="form-stack" onSubmit={save}>
            <Field label="Field name">
              <Input
                aria-label="Field name"
                required
                maxLength={100}
                value={edit.label}
                onChange={(e) => setEdit({ ...edit, label: e.target.value })}
              />
            </Field>
            <Field label="Area">
              <FilterSelect
                label="Field area"
                value={edit.scope}
                onChange={(scope) =>
                  setEdit({ ...edit, scope: scope as FieldScope })
                }
                options={areas}
              />
            </Field>
            <Field label="Field type">
              <FilterSelect
                label="Field type"
                value={edit.type}
                onChange={(type) =>
                  setEdit({
                    ...edit,
                    type: type as CustomField["type"],
                    listId: type === "dropdown" ? edit.listId : undefined,
                  })
                }
                options={["text", "number", "date", "dropdown", "checkbox"]}
              />
            </Field>
            {edit.type === "dropdown" && (
              <>
                <Field label="Dropdown list">
                  <FilterSelect
                    label="Field dropdown list"
                    value={edit.listId ?? ""}
                    onChange={(listId) => setEdit({ ...edit, listId })}
                    options={[
                      { value: "", label: "Choose a list" },
                      ...data.dropdownLists.map((l) => ({
                        value: l.id,
                        label: l.name,
                      })),
                    ]}
                  />
                </Field>
                <Link
                  className="text-link"
                  href="/settings?tab=fields&sub=dropdowns"
                >
                  Create or manage dropdown lists
                </Link>
              </>
            )}
            <CheckField
              label="Required when saving a record"
              checked={edit.required}
              onChange={(required) => setEdit({ ...edit, required })}
            />
            <p className="muted text-sm">
              Existing finalized payslips are not changed when fields are added
              or edited.
            </p>
            <div className="form-actions">
              <Button variant="outline" onClick={() => setEdit(null)}>
                Cancel
              </Button>
              <Button type="submit">Save field</Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!remove}
        onOpenChange={(v) => !v && setRemove(null)}
        title="Delete custom field?"
        description="This removes the field and its values from current employee, attendance, and draft payroll records. Finalized payslip details are kept."
      >
        <p>
          {remove?.label} · {remove ? customFieldUsage(data, remove.id) : 0}{" "}
          records with values
        </p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (remove && update((d) => deleteCustomField(d, remove.id))) {
                setRemove(null);
                toast.success("Field and current values deleted.");
              }
            }}
          >
            Delete field
          </Button>
        </div>
      </Modal>
    </>
  );
}

export function DropdownListsPanel({ initialList }: { initialList?: string }) {
  const { data, update } = useHR();
  const [selected, setSelected] = useState(
    initialList ?? data.dropdownLists[0]?.id ?? "",
  );
  const [editList, setEditList] = useState<DropdownList | null>(null);
  const [editOption, setEditOption] = useState<DropdownOption | null>(null);
  const [assignField, setAssignField] = useState<CustomField | null>(null);
  const [remove, setRemove] = useState<{
    kind: "list" | "option";
    id: string;
  } | null>(null);
  const list = data.dropdownLists.find((l) => l.id === selected);
  const linkedFields = list
    ? data.customFields.filter((f) => f.listId === list.id)
    : [];
  function saveAssignedField(e: FormEvent) {
    e.preventDefault();
    if (!assignField || !list) return;
    if (!list.options.some((o) => o.active))
      return toast.error("Add at least one active option before assigning this list.");
    const field: CustomField = {
      ...assignField,
      label: assignField.label.trim(),
      type: "dropdown",
      listId: list.id,
    };
    if (
      update((d) => ({
        ...d,
        customFields: [...d.customFields, field],
      }))
    ) {
      setAssignField(null);
      const areaLabel = areas.find((a) => a.value === field.scope)?.label;
      toast.success(`Added "${field.label}" to ${areaLabel}.`);
    }
  }
  function saveList(e: FormEvent) {
    e.preventDefault();
    if (!editList) return;
    const value = { ...editList, name: editList.name.trim() };
    if (
      update((d) => ({
        ...d,
        dropdownLists: d.dropdownLists.some((l) => l.id === value.id)
          ? d.dropdownLists.map((l) =>
              l.id === value.id ? { ...l, name: value.name } : l,
            )
          : [...d.dropdownLists, value],
      }))
    ) {
      setSelected(value.id);
      setEditList(null);
      toast.success("Dropdown list saved.");
    }
  }
  function saveOption(e: FormEvent) {
    e.preventDefault();
    if (!list || !editOption) return;
    const value = { ...editOption, label: editOption.label.trim() };
    if (
      update((d) => ({
        ...d,
        dropdownLists: d.dropdownLists.map((l) =>
          l.id === list.id
            ? {
                ...l,
                options: l.options.some((o) => o.id === value.id)
                  ? l.options.map((o) => (o.id === value.id ? value : o))
                  : [...l.options, value],
              }
            : l,
        ),
      }))
    ) {
      setEditOption(null);
      toast.success("Option saved. Existing selections are preserved.");
    }
  }
  function move(id: string, delta: number) {
    if (!list) return;
    update((d) => ({
      ...d,
      dropdownLists: d.dropdownLists.map((l) => {
        if (l.id !== list.id) return l;
        const options = [...l.options];
        const index = options.findIndex((o) => o.id === id);
        const target = index + delta;
        if (index < 0 || target < 0 || target >= options.length) return l;
        [options[index], options[target]] = [options[target], options[index]];
        return { ...l, options };
      }),
    }));
  }
  function deleteEntry() {
    if (!remove) return;
    if (
      update((d) => {
        if (remove.kind === "list") {
          if (d.customFields.some((f) => f.listId === remove.id))
            throw new Error(
              "This list is used by custom fields. Reassign or delete those fields first.",
            );
          return {
            ...d,
            dropdownLists: d.dropdownLists.filter((l) => l.id !== remove.id),
          };
        }
        if (!list) throw new Error("Choose a dropdown list.");
        if (dropdownOptionUsage(d, list.id, remove.id))
          throw new Error(
            "This option has saved selections. Reassign those records or deactivate the option instead.",
          );
        return {
          ...d,
          dropdownLists: d.dropdownLists.map((l) =>
            l.id === list.id
              ? { ...l, options: l.options.filter((o) => o.id !== remove.id) }
              : l,
          ),
        };
      })
    ) {
      if (remove.kind === "list") setSelected("");
      setRemove(null);
      toast.success("Entry deleted.");
    }
  }
  return (
    <>
      <Panel
        title="Dropdown lists"
        description="Create choices once and reuse them in employee, attendance, or payroll fields."
        action={
          <Button
            onClick={() =>
              setEditList({ id: crypto.randomUUID(), name: "", options: [] })
            }
          >
            <Plus size={16} />
            Add dropdown list
          </Button>
        }
      >
        <div className="settings-form">
          <FilterSelect
            label="Dropdown list"
            value={selected}
            onChange={setSelected}
            options={[
              { value: "", label: "Choose a dropdown list" },
              ...data.dropdownLists.map((l) => ({
                value: l.id,
                label: l.name,
              })),
            ]}
          />
          {list ? (
            <>
              <div className="dropdown-list-heading">
                <div>
                  <h3>{list.name}</h3>
                  <p className="muted text-sm">
                    {list.options.filter((o) => o.active).length} active options
                    ·{" "}
                    {
                      data.customFields.filter((f) => f.listId === list.id)
                        .length
                    }{" "}
                    fields use this list
                  </p>
                </div>
                <div className="heading-actions">
                  <Button
                    variant="outline"
                    disabled={!list.options.some((o) => o.active)}
                    onClick={() =>
                      setAssignField({
                        id: crypto.randomUUID(),
                        label: list.name,
                        scope: "employee",
                        type: "dropdown",
                        required: false,
                        listId: list.id,
                      })
                    }
                  >
                    Assign to form
                  </Button>
                  <Button variant="outline" onClick={() => setEditList(list)}>
                    Rename list
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setRemove({ kind: "list", id: list.id })}
                  >
                    Delete list
                  </Button>
                  <Button
                    onClick={() =>
                      setEditOption({
                        id: crypto.randomUUID(),
                        label: "",
                        active: true,
                      })
                    }
                  >
                    <Plus size={16} />
                    Add option
                  </Button>
                </div>
              </div>
              <p className="info-notice">
                {linkedFields.length
                  ? `Shown in: ${linkedFields
                      .map(
                        (f) =>
                          `${areas.find((a) => a.value === f.scope)?.label} (${f.label})`,
                      )
                      .join(", ")}.`
                  : "Not assigned to any form yet. Add at least one option, then click Assign to form to show this dropdown in Employees, Attendance, or Payroll."}
              </p>
              <div className="config-records">
                {list.options.map((option, i) => (
                  <div className="config-record" key={option.id}>
                    <div>
                      <strong>{option.label}</strong>
                      <p>
                        {dropdownOptionUsage(data, list.id, option.id)} saved
                        selections
                      </p>
                    </div>
                    <Status value={option.active ? "Active" : "Inactive"} />
                    <div className="row-actions">
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={i === 0}
                        aria-label={`Move ${option.label} up`}
                        onClick={() => move(option.id, -1)}
                      >
                        <ChevronUp size={16} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={i === list.options.length - 1}
                        aria-label={`Move ${option.label} down`}
                        onClick={() => move(option.id, 1)}
                      >
                        <ChevronDown size={16} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit option ${option.label}`}
                        onClick={() => setEditOption(option)}
                      >
                        <Pencil size={16} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`${option.active ? "Deactivate" : "Activate"} option ${option.label}`}
                        onClick={() => {
                          if (
                            update((d) => ({
                              ...d,
                              dropdownLists: d.dropdownLists.map((l) =>
                                l.id === list.id
                                  ? {
                                      ...l,
                                      options: l.options.map((o) =>
                                        o.id === option.id
                                          ? { ...o, active: !o.active }
                                          : o,
                                      ),
                                    }
                                  : l,
                              ),
                            }))
                          )
                            toast.success("Option status updated.");
                        }}
                      >
                        <Power size={16} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete option ${option.label}`}
                        onClick={() =>
                          setRemove({ kind: "option", id: option.id })
                        }
                      >
                        <Trash2 size={16} />
                      </Button>
                    </div>
                  </div>
                ))}
                {!list.options.length && (
                  <Empty
                    title="No options yet"
                    description="Add the choices users should see in this dropdown."
                  />
                )}
              </div>
            </>
          ) : (
            <Empty
              title={
                data.dropdownLists.length
                  ? "Choose a list to manage"
                  : "No dropdown lists yet"
              }
              description="Create a list such as Staff grade, Project site, or Pay category."
            />
          )}
        </div>
      </Panel>
      <Modal
        open={!!editList}
        onOpenChange={(v) => !v && setEditList(null)}
        title="Dropdown list"
        description="Give this list a clear name."
      >
        {editList && (
          <form className="form-stack" onSubmit={saveList}>
            <Field label="List name">
              <Input
                aria-label="List name"
                required
                maxLength={100}
                value={editList.name}
                onChange={(e) =>
                  setEditList({ ...editList, name: e.target.value })
                }
              />
            </Field>
            <div className="form-actions">
              <Button variant="outline" onClick={() => setEditList(null)}>
                Cancel
              </Button>
              <Button type="submit">Save list</Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!editOption}
        onOpenChange={(v) => !v && setEditOption(null)}
        title="Dropdown option"
        description="Renaming an option keeps existing records linked to it."
      >
        {editOption && (
          <form className="form-stack" onSubmit={saveOption}>
            <Field label="Option label">
              <Input
                aria-label="Option label"
                required
                maxLength={150}
                value={editOption.label}
                onChange={(e) =>
                  setEditOption({ ...editOption, label: e.target.value })
                }
              />
            </Field>
            <CheckField
              label="Active"
              checked={editOption.active}
              onChange={(active) => setEditOption({ ...editOption, active })}
            />
            <div className="form-actions">
              <Button variant="outline" onClick={() => setEditOption(null)}>
                Cancel
              </Button>
              <Button type="submit">Save option</Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!assignField}
        onOpenChange={(v) => !v && setAssignField(null)}
        title="Assign dropdown to a form"
        description="Create a dropdown field using this list so it appears under Extra details."
      >
        {assignField && (
          <form className="form-stack" onSubmit={saveAssignedField}>
            <Field label="Field label">
              <Input
                aria-label="Assigned field label"
                required
                maxLength={100}
                value={assignField.label}
                onChange={(e) =>
                  setAssignField({ ...assignField, label: e.target.value })
                }
              />
            </Field>
            <Field label="Area">
              <FilterSelect
                label="Assigned field area"
                value={assignField.scope}
                onChange={(scope) =>
                  setAssignField({
                    ...assignField,
                    scope: scope as FieldScope,
                  })
                }
                options={areas}
              />
            </Field>
            <CheckField
              label="Required when saving a record"
              checked={assignField.required}
              onChange={(required) =>
                setAssignField({ ...assignField, required })
              }
            />
            <div className="form-actions">
              <Button variant="outline" onClick={() => setAssignField(null)}>
                Cancel
              </Button>
              <Button type="submit">Add to form</Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!remove}
        onOpenChange={(v) => !v && setRemove(null)}
        title={
          remove?.kind === "list"
            ? "Delete dropdown list?"
            : "Delete dropdown option?"
        }
        description={
          remove?.kind === "list"
            ? "Lists used by fields must be reassigned before deletion."
            : "Options used by current records cannot be deleted. You can deactivate them instead."
        }
      >
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(null)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={deleteEntry}>
            Delete entry
          </Button>
        </div>
      </Modal>
    </>
  );
}

"use client";

import Link from "next/link";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useHR } from "./provider";
import { DatePicker, Field, FilterSelect } from "./shared";
import {
  fieldsFor,
  fieldValueLabel,
  type FieldScope,
  type FieldValues,
} from "@/lib/hr";

export function CustomInputs({
  scope,
  values = {},
  onChange,
}: {
  scope: FieldScope;
  values?: FieldValues;
  onChange: (values: FieldValues) => void;
}) {
  const { data } = useHR();
  const fields = fieldsFor(data, scope);
  if (!fields.length) return null;
  return (
    <div className="form-stack">
      <div className="form-divider">
        <span>EXTRA DETAILS</span>
      </div>
      <div className="form-grid">
        {fields.map((field) => {
          const value = values[field.id];
          const change = (v: string | number | boolean) =>
            onChange({ ...values, [field.id]: v });
          const options =
            data.dropdownLists
              .find((l) => l.id === field.listId)
              ?.options.filter((o) => o.active || o.id === value) ?? [];
          return (
            <div key={field.id} className="custom-field">
              <Field
                label={`${field.label}${field.required ? " *" : ""}`}
              >
                {field.type === "checkbox" ? (
                  <Label className="check-field">
                    <Checkbox
                      aria-label={field.label}
                      checked={value === true}
                      onCheckedChange={(checked) => change(checked)}
                    />
                    Yes
                  </Label>
                ) : field.type === "dropdown" ? (
                  <FilterSelect
                    label={field.label}
                    value={String(value ?? "")}
                    onChange={change}
                    options={[
                      {
                        value: "",
                        label: `Choose ${field.label.toLowerCase()}`,
                      },
                      ...options.map((o) => ({
                        value: o.id,
                        label: `${o.label}${o.active ? "" : " (inactive)"}`,
                        disabled: !o.active && o.id !== value,
                      })),
                    ]}
                  />
                ) : field.type === "date" ? (
                  <DatePicker
                    label={field.label}
                    clearable={!field.required}
                    value={String(value ?? "")}
                    onChange={change}
                  />
                ) : (
                  <Input
                    aria-label={field.label}
                    type={field.type === "number" ? "number" : "text"}
                    required={field.required}
                    step="any"
                    value={value === undefined ? "" : String(value)}
                    onChange={(e) =>
                      change(
                        field.type === "number" && e.target.value !== ""
                          ? Number(e.target.value)
                          : e.target.value,
                      )
                    }
                  />
                )}
              </Field>
              {field.type === "dropdown" && (
                <Link
                  className="text-link"
                  href={`/settings?tab=fields&sub=dropdowns&list=${field.listId}`}
                >
                  Manage options
                </Link>
              )}
            </div>
          );
        })}
      </div>
      <Link
        className="text-link"
        href={`/settings?tab=fields&sub=custom&area=${scope}`}
      >
        Manage{" "}
        {scope === "employee"
          ? "employee"
          : scope === "attendance"
            ? "attendance"
            : "payroll"}{" "}
        fields
      </Link>
    </div>
  );
}

export function CustomValues({
  scope,
  values = {},
}: {
  scope: FieldScope;
  values?: FieldValues;
}) {
  const { data } = useHR();
  const fields = fieldsFor(data, scope);
  if (!fields.length) return null;
  return (
    <dl className="custom-values">
      {fields.map((f) => (
        <div key={f.id}>
          <dt>{f.label}</dt>
          <dd>{fieldValueLabel(data, f, values[f.id]) || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

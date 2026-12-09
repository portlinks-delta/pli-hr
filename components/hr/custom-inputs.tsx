"use client";

import Link from "next/link";
import { Input } from "@/components/ui/input";
import { useHR } from "./provider";
import { Field, FilterSelect } from "./shared";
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
  bulk,
  applied = [],
  onApply,
}: {
  scope: FieldScope;
  values?: FieldValues;
  onChange: (values: FieldValues) => void;
  bulk?: boolean;
  applied?: string[];
  onApply?: (ids: string[]) => void;
}) {
  const { data } = useHR();
  const fields = fieldsFor(data, scope);
  if (!fields.length) return null;
  return (
    <div className="form-stack">
      <div className="form-divider">
        <span>EXTRA DETAILS</span>
      </div>
      {bulk && (
        <p className="muted text-sm">
          Select fields to apply to all targeted records. Other saved values
          stay unchanged.
        </p>
      )}
      <div className="form-grid">
        {fields.map((field) => {
          const value = values[field.id];
          const disabled = !!bulk && !applied.includes(field.id);
          const change = (v: string | number | boolean) =>
            onChange({ ...values, [field.id]: v });
          const options =
            data.dropdownLists
              .find((l) => l.id === field.listId)
              ?.options.filter((o) => o.active || o.id === value) ?? [];
          return (
            <div key={field.id} className="custom-field">
              <Field
                label={`${field.label}${field.required && !bulk ? " *" : ""}`}
              >
                {bulk && (
                  <label className="check-field">
                    <input
                      type="checkbox"
                      aria-label={`Apply ${field.label}`}
                      checked={!disabled}
                      onChange={(e) =>
                        onApply?.(
                          e.target.checked
                            ? [...applied, field.id]
                            : applied.filter((id) => id !== field.id),
                        )
                      }
                    />
                    Apply this field
                  </label>
                )}
                {field.type === "checkbox" ? (
                  <label className="check-field">
                    <input
                      type="checkbox"
                      aria-label={field.label}
                      disabled={disabled}
                      checked={value === true}
                      onChange={(e) => change(e.target.checked)}
                    />
                    Yes
                  </label>
                ) : field.type === "dropdown" ? (
                  <FilterSelect
                    label={field.label}
                    disabled={disabled}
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
                ) : (
                  <Input
                    aria-label={field.label}
                    disabled={disabled}
                    type={
                      field.type === "number"
                        ? "number"
                        : field.type === "date"
                          ? "date"
                          : "text"
                    }
                    required={field.required && !bulk}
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
                  href={`/configuration?section=dropdowns&list=${field.listId}`}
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
        href={`/configuration?section=fields&area=${scope}`}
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

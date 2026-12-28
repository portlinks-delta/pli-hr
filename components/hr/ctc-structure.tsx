"use client";

import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useHR } from "./provider";
import { FilterSelect, Panel } from "./shared";
import {
  BALANCE_NAME,
  percentTotal,
  saveStructure,
  structureError,
  structureRows,
  TAXABLE,
  type StructureRow,
  type Taxable,
} from "@/lib/hr";

export function CtcStructure() {
  const { data, update } = useHR();
  const [basic, setBasic] = useState(
    data.config.salaryStructure?.basicPercent ?? 50,
  );
  const [rows, setRows] = useState<StructureRow[]>(() => structureRows(data));
  const [error, setError] = useState("");
  const total = percentTotal(basic, rows);
  function change(at: number, patch: Partial<StructureRow>) {
    setRows(rows.map((r, i) => (i === at ? { ...r, ...patch } : r)));
    setError("");
  }
  function save(e: FormEvent) {
    e.preventDefault();
    const problem = structureError(data, basic, rows);
    setError(problem);
    if (!problem && update((d) => saveStructure(d, basic, rows)))
      toast.success("CTC structure saved. Current salaries are unchanged.");
  }
  const valueInput = (
    label: string,
    value: number,
    onChange: (n: number) => void,
  ) => (
    <Input
      className="w-28"
      aria-label={label}
      required
      type="number"
      min="0"
      step="any"
      value={Number.isNaN(value) ? "" : value}
      onChange={(e) =>
        onChange(e.target.value === "" ? NaN : Number(e.target.value))
      }
    />
  );
  return (
    <Panel
      title="CTC structure"
      description="How Fill from CTC splits an employee's annual CTC. It does not change anyone's current salary."
      action={
        <Button
          variant="outline"
          onClick={() =>
            setRows([
              ...rows,
              { name: "", method: "fixed", value: 0, taxable: "Yes", custom: true },
            ])
          }
        >
          <Plus size={16} />
          Add component
        </Button>
      }
    >
      <form className="form-stack" onSubmit={save}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Salary component</TableHead>
              <TableHead>% of CTC or monthly amount</TableHead>
              <TableHead>Percentage or fixed</TableHead>
              <TableHead>Taxable</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Basic Salary</TableCell>
              <TableCell>
                {valueInput("Basic Salary value", basic, (n) => {
                  setBasic(n);
                  setError("");
                })}
              </TableCell>
              <TableCell>Percentage</TableCell>
              <TableCell>Yes</TableCell>
              <TableCell />
            </TableRow>
            {rows.map((row, i) => {
              const label = row.name || `Component ${i + 1}`;
              return (
                <TableRow key={row.itemId ?? i}>
                  <TableCell>
                    {row.custom ? (
                      <Input
                        className="min-w-36"
                        aria-label={`Component ${i + 1} name`}
                        maxLength={100}
                        placeholder="Custom allowance"
                        value={row.name}
                        onChange={(e) => change(i, { name: e.target.value })}
                      />
                    ) : (
                      row.name
                    )}
                  </TableCell>
                  <TableCell>
                    {valueInput(`${label} value`, row.value, (value) =>
                      change(i, { value }),
                    )}
                  </TableCell>
                  <TableCell>
                    {row.name === BALANCE_NAME ? (
                      "Percentage"
                    ) : (
                      <FilterSelect
                        label={`${label} calculation`}
                        value={row.method}
                        onChange={(v) =>
                          change(i, { method: v as StructureRow["method"] })
                        }
                        options={[
                          { value: "percent", label: "Percentage" },
                          { value: "fixed", label: "Fixed" },
                        ]}
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    <FilterSelect
                      label={`${label} taxable`}
                      value={row.taxable}
                      onChange={(v) => change(i, { taxable: v as Taxable })}
                      options={TAXABLE}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="row-actions">
                      {row.custom && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Remove ${label}`}
                          onClick={() =>
                            setRows(rows.filter((_, at) => at !== i))
                          }
                        >
                          <Trash2 size={15} />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <div className="settings-form form-stack">
        <div className="info-strip">
          <span>
            Total percentage. Fixed amounts and rounding are balanced in{" "}
            {BALANCE_NAME}.
          </span>
          <strong>{Number.isNaN(total) ? "—" : `${total}%`}</strong>
        </div>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="form-actions">
          <Button type="submit">Save CTC structure</Button>
        </div>
        </div>
      </form>
    </Panel>
  );
}

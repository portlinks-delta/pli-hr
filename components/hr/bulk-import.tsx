"use client";

import { useState } from "react";
import { Download, FileUp, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useHR } from "./provider";
import { RequestedBy } from "./preview";
import { downloadExcel } from "./excel";
import { Field, FileButton, FilterSelect, Modal } from "./shared";
import {
  IMPORT_ACCEPT,
  isImportFile,
  readImportFile,
  type HRData,
  type ImportOutcome,
  type ImportResult,
  type ImportTable,
  type SheetRows,
} from "@/lib/hr";

const ACTION_LABEL: Record<ImportResult["action"], string> = {
  add: "Add",
  update: "Update",
  skip: "Skip",
  error: "Error",
};

/**
 * Shared bulk import dialog: download template → upload Excel (or CSV) → preview → import.
 * `run` must be pure; it runs once for the preview and again on the latest data
 * when importing, so concurrent edits are not lost.
 */
export function BulkImport({
  label = "Import",
  title,
  description,
  templateName,
  template,
  modes,
  run,
  disabled,
  disabledReason,
  approval,
}: {
  label?: string;
  title: string;
  description: string;
  templateName: string;
  template: (data: HRData) => SheetRows;
  modes?: { value: string; label: string }[];
  run: (data: HRData, table: ImportTable, mode: string) => ImportOutcome;
  disabled?: boolean;
  disabledReason?: string;
  /** Holds back the changes that need approval. */
  approval?: { note: string; gate: (before: HRData, after: HRData) => HRData };
}) {
  const { data, update } = useHR();
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [table, setTable] = useState<ImportTable | null>(null);
  const [mode, setMode] = useState(modes?.[0]?.value ?? "");
  const preview = table ? run(data, table, mode).results : [];
  const count = (a: ImportResult["action"]) =>
    preview.filter((r) => r.action === a).length;
  const changes = count("add") + count("update");

  function reset() {
    setTable(null);
    setFileName("");
  }
  async function readFile(file: File) {
    if (!isImportFile(file.name))
      return toast.error("Choose an Excel file (.xlsx or .xls) or a CSV file.");
    if (file.size > 5e6) return toast.error("Choose a file smaller than 5 MB.");
    let parsed: ImportTable;
    try {
      parsed = await readImportFile(file.name, await file.arrayBuffer());
    } catch {
      return toast.error(
        "This file could not be read. If it has a password, remove it and try again.",
      );
    }
    if (!parsed.headers.length || !parsed.rows.length)
      return toast.error("The file has no data rows below the header row.");
    if (parsed.rows.length > 20000)
      return toast.error("Import at most 20,000 rows at a time.");
    setFileName(file.name);
    setTable(parsed);
  }
  function commit() {
    if (!table) return;
    let results: ImportResult[] = [];
    const saved = update((d) => {
      const outcome = run(d, table, mode);
      results = outcome.results;
      return approval ? approval.gate(d, outcome.data) : outcome.data;
    });
    if (!saved) return;
    const n = (a: ImportResult["action"]) =>
      results.filter((r) => r.action === a).length;
    toast.success(
      `Import complete: ${n("add")} added, ${n("update")} updated, ${n("skip")} skipped, ${n("error")} with errors.${approval ? " Changes that need approval were sent to Approvals." : ""}`,
    );
    setOpen(false);
    reset();
  }
  function downloadProblems() {
    downloadExcel(`${templateName.replace(/\.xlsx$/, "")}-problems.xlsx`, [
      ["Line", "Record", "Result", "Message"],
      ...preview
        .filter((r) => r.action === "error" || r.action === "skip")
        .map((r) => [r.line, r.label, ACTION_LABEL[r.action], r.message]),
    ]);
  }

  return (
    <>
      <Button
        variant="outline"
        disabled={disabled}
        title={disabled ? disabledReason : undefined}
        onClick={() => setOpen(true)}
      >
        <Upload size={16} />
        {label}
      </Button>
      <Modal
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) reset();
        }}
        title={title}
        description={description}
        wide
      >
        <div className="form-stack">
          <div className="import-steps">
            <Button
              variant="outline"
              type="button"
              onClick={() => downloadExcel(templateName, template(data))}
            >
              <Download size={16} />
              Download template
            </Button>
            <FileButton
              className="import-drop"
              label="Excel file to import"
              accept={IMPORT_ACCEPT}
              onFile={readFile}
            >
              <FileUp size={18} />
              <span>{fileName || "Choose an Excel file"}</span>
            </FileButton>
          </div>
          {modes && (
            <Field label="If a record already exists">
              <FilterSelect
                label="Import mode"
                value={mode}
                onChange={setMode}
                options={modes}
              />
            </Field>
          )}
          {table && (
            <>
              <div className="import-summary" aria-live="polite">
                <span className="import-tag add">{count("add")} to add</span>
                <span className="import-tag update">
                  {count("update")} to update
                </span>
                <span className="import-tag skip">{count("skip")} skipped</span>
                <span className="import-tag error">
                  {count("error")} errors
                </span>
                {(count("error") > 0 || count("skip") > 0) && (
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    onClick={downloadProblems}
                  >
                    <Download size={14} />
                    Download problems
                  </Button>
                )}
              </div>
              <div className="import-preview">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Line</TableHead>
                      <TableHead>Record</TableHead>
                      <TableHead>Result</TableHead>
                      <TableHead>Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.slice(0, 500).map((r, i) => (
                      <TableRow key={`${r.line}-${i}`}>
                        <TableCell>{r.line}</TableCell>
                        <TableCell>{r.label}</TableCell>
                        <TableCell>
                          <span className={`import-tag ${r.action}`}>
                            {ACTION_LABEL[r.action]}
                          </span>
                        </TableCell>
                        <TableCell>{r.message}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {preview.length > 500 && (
                  <p className="muted text-sm">
                    Showing the first 500 of {preview.length} results.
                  </p>
                )}
              </div>
            </>
          )}
          {approval && (
            <>
              <RequestedBy />
              <p className="muted text-sm">{approval.note}</p>
            </>
          )}
          <div className="form-actions">
            <Button
              variant="outline"
              type="button"
              onClick={() => {
                setOpen(false);
                reset();
              }}
            >
              Cancel
            </Button>
            <Button type="button" disabled={!changes} onClick={commit}>
              {changes
                ? `Import ${changes} record${changes === 1 ? "" : "s"}`
                : "Import"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

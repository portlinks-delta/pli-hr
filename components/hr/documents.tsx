"use client";

import { useState, type FormEvent } from "react";
import { Eye, FileText, Trash2, Upload } from "lucide-react";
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
import {
  Empty,
  Field,
  FileButton,
  FilterSelect,
  Modal,
  PageHeading,
  Panel,
  Person,
} from "./shared";
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_CATEGORIES,
  documentFileError,
  fileSizeLabel,
  prettyDate,
  today,
  type DocumentCategory,
  type EmployeeDocument,
} from "@/lib/hr";

type Errors = { employee?: string; file?: string };

/** `ownerId` fixes the employee, for someone adding their own document. */
export function UploadForm({
  ownerId,
  onSaved,
}: {
  ownerId?: string;
  onSaved?: (employeeId: string) => void;
}) {
  const { data, update } = useHR();
  const [employeeId, setEmployeeId] = useState(ownerId ?? "");
  const [category, setCategory] = useState<DocumentCategory>("ID proof");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const employees = data.employees
    .filter((e) => e.status === "Active")
    .sort((a, b) => a.name.localeCompare(b.name));

  function save(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!employeeId) found.employee = "Choose an employee.";
    if (!file) found.file = errors.file ?? "Choose a file.";
    setErrors(found);
    if (!file || !employeeId) return;
    const saved = update((d) => ({
      ...d,
      documents: [
        {
          id: crypto.randomUUID(),
          employeeId,
          category,
          description: description.trim(),
          fileName: file.name,
          size: file.size,
          uploadedOn: today(),
        },
        ...(d.documents ?? []),
      ],
    }));
    if (!saved) return;
    toast.success("Document saved.");
    setDescription("");
    setFile(null);
    onSaved?.(employeeId);
  }

  return (
    <Panel
      title="Add document"
      description="Demo: only the file's name, size and date are saved, not the file itself."
    >
      <form className="settings-form form-stack" onSubmit={save}>
        {!ownerId && (
          <Field label="Employee">
            <FilterSelect
              label="Employee"
              value={employeeId}
              onChange={(id) => {
                setEmployeeId(id);
                setErrors((e) => ({ ...e, employee: undefined }));
              }}
              options={[
                { value: "", label: "Choose an employee" },
                ...employees.map((e) => ({
                  value: e.id,
                  label: `${e.name} (${e.code ?? e.id})`,
                })),
              ]}
            />
            {errors.employee && (
              <p role="alert" className="field-error">
                {errors.employee}
              </p>
            )}
          </Field>
        )}
        <Field label="Category">
          <FilterSelect
            label="Category"
            value={category}
            onChange={(v) => setCategory(v as DocumentCategory)}
            options={[...DOCUMENT_CATEGORIES]}
          />
        </Field>
        <Field label="Description (optional)">
          <Input
            aria-label="Description (optional)"
            placeholder="For example, Aadhaar card or offer letter"
            maxLength={150}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <Field label="File">
          <div className="document-file">
            <FileButton
              label="Document file"
              accept={DOCUMENT_ACCEPT}
              onFile={(chosen) => {
                const problem = documentFileError(chosen);
                setFile(
                  problem ? null : { name: chosen.name, size: chosen.size },
                );
                setErrors((x) => ({ ...x, file: problem || undefined }));
              }}
            >
              <Upload size={16} />
              {file ? "Change file" : "Choose file"}
            </FileButton>
            <span className="muted text-sm">
              {file
                ? `${file.name} · ${fileSizeLabel(file.size)}`
                : "PDF, JPG or PNG, up to 5 MB."}
            </span>
          </div>
          {errors.file && (
            <p role="alert" className="field-error">
              {errors.file}
            </p>
          )}
        </Field>
        <div className="form-actions">
          <Button type="submit">
            <Upload size={16} />
            Save document
          </Button>
        </div>
      </form>
    </Panel>
  );
}

export function DocumentDetails({
  document,
  employeeName,
}: {
  document: EmployeeDocument;
  employeeName: string;
}) {
  return (
    <>
      <div className="document-preview">
        <FileText size={34} />
        <span>{document.fileName}</span>
      </div>
      <div className="salary-breakdown">
        {[
          ["Employee", employeeName],
          ["Category", document.category],
          ["Description", document.description || "—"],
          ["Size", fileSizeLabel(document.size)],
          ["Added", prettyDate(document.uploadedOn)],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
    </>
  );
}

export function DocumentsPage() {
  const { data, update } = useHR();
  const [filter, setFilter] = useState("");
  const [view, setView] = useState<EmployeeDocument | null>(null);
  const [remove, setRemove] = useState<EmployeeDocument | null>(null);
  const documents = data.documents ?? [];
  const employee = (id: string) => data.employees.find((e) => e.id === id);
  const owners = data.employees
    .filter((e) => documents.some((d) => d.employeeId === e.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  // Fall back to everyone when the chosen employee has no documents left.
  const shown = owners.some((e) => e.id === filter) ? filter : "";
  const rows = documents.filter((d) => !shown || d.employeeId === shown);

  return (
    <>
      <PageHeading
        title="Documents"
        description="Keep ID proofs, letters and other documents for each employee."
      />
      <UploadForm onSaved={(id) => setFilter((f) => (f ? id : f))} />
      <Panel
        className="document-list"
        title="Saved documents"
        description={`${rows.length} ${rows.length === 1 ? "document" : "documents"}`}
        action={
          <FilterSelect
            label="Filter by employee"
            value={shown}
            onChange={setFilter}
            options={[
              { value: "", label: "All employees" },
              ...owners.map((e) => ({ value: e.id, label: e.name })),
            ]}
          />
        }
      >
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Document</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Added</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((d) => {
                const e = employee(d.employeeId);
                return (
                  <TableRow key={d.id}>
                    <TableCell>
                      <Person
                        name={e?.name ?? "Unknown"}
                        subtitle={e?.code ?? e?.id}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="document-name">
                        <strong>{d.description || d.fileName}</strong>
                        <small className="muted">
                          {d.description && `${d.fileName} · `}
                          {fileSizeLabel(d.size)}
                        </small>
                      </div>
                    </TableCell>
                    <TableCell>{d.category}</TableCell>
                    <TableCell>{prettyDate(d.uploadedOn)}</TableCell>
                    <TableCell>
                      <div className="row-actions">
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`View ${d.fileName}`}
                          onClick={() => setView(d)}
                        >
                          <Eye size={15} />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Remove ${d.fileName}`}
                          onClick={() => setRemove(d)}
                        >
                          <Trash2 size={15} />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <Empty
            title="No documents yet"
            description="Choose an employee and a file above to add the first one."
          />
        )}
      </Panel>
      <Modal
        open={view !== null}
        onOpenChange={(open) => !open && setView(null)}
        title="Document details"
        description="Demo preview. The file itself is not stored."
      >
        {view && (
          <DocumentDetails
            document={view}
            employeeName={employee(view.employeeId)?.name ?? "Unknown"}
          />
        )}
      </Modal>
      <Modal
        open={remove !== null}
        onOpenChange={(open) => !open && setRemove(null)}
        title="Remove document?"
        description="This removes the document from the employee's records."
      >
        <p className="font-medium document-remove-name">{remove?.fileName}</p>
        <p className="muted text-sm">
          {remove && employee(remove.employeeId)?.name}
        </p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (
                remove &&
                update((d) => ({
                  ...d,
                  documents: d.documents?.filter((x) => x.id !== remove.id),
                }))
              ) {
                setRemove(null);
                toast.success("Document removed.");
              }
            }}
          >
            Remove document
          </Button>
        </div>
      </Modal>
    </>
  );
}

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Download, ExternalLink, Eye, FileText, Trash2, Upload } from "lucide-react";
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
import { deleteFiles, loadFile, saveFiles } from "@/lib/file-store";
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
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const employees = data.employees
    .filter((e) => e.status === "Active")
    .sort((a, b) => a.name.localeCompare(b.name));

  async function save(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!employeeId) found.employee = "Choose an employee.";
    if (!files.length) found.file = errors.file ?? "Choose a file.";
    setErrors(found);
    if (!files.length || !employeeId || saving) return;
    const added = files.map((file) => ({ id: crypto.randomUUID(), file }));
    setSaving(true);
    try {
      await saveFiles(added);
    } catch {
      toast.error("Could not store the files. Browser storage is full or unavailable.");
      return;
    } finally {
      setSaving(false);
    }
    const saved = update((d) => ({
      ...d,
      documents: [
        ...added.map(({ id, file }) => ({
          id,
          employeeId,
          category,
          description: description.trim(),
          fileName: file.name,
          size: file.size,
          uploadedOn: today(),
        })),
        ...(d.documents ?? []),
      ],
    }));
    if (!saved) {
      await deleteFiles(added.map((a) => a.id)).catch(() => {});
      return;
    }
    toast.success(
      added.length === 1 ? "Document saved." : `${added.length} documents saved.`,
    );
    setDescription("");
    setFiles([]);
    onSaved?.(employeeId);
  }

  return (
    <Panel
      title="Add document"
      description="Files are stored only in this browser, until there is a backend."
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
              onFiles={(chosen) => {
                const bad = chosen.find((f) => documentFileError(f));
                const problem = bad && documentFileError(bad);
                setFiles(bad ? [] : chosen);
                setErrors((x) => ({
                  ...x,
                  file:
                    problem && chosen.length > 1
                      ? `${bad.name}: ${problem}`
                      : problem,
                }));
              }}
            >
              <Upload size={16} />
              {files.length ? "Change files" : "Choose files"}
            </FileButton>
            <span className="muted text-sm">
              {files.length
                ? files
                    .map((f) => `${f.name} · ${fileSizeLabel(f.size)}`)
                    .join(", ")
                : "PDF, JPG or PNG, up to 5 MB each."}
            </span>
          </div>
          {errors.file && (
            <p role="alert" className="field-error">
              {errors.file}
            </p>
          )}
        </Field>
        <div className="form-actions">
          <Button type="submit" disabled={saving}>
            <Upload size={16} />
            {files.length > 1 ? "Save documents" : "Save document"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

/** Shows a stored file with links to open or download it. */
export function FilePreview({ id, fileName }: { id: string; fileName: string }) {
  // undefined while loading, null when this browser does not have the file.
  const [url, setUrl] = useState<string | null>();
  useEffect(() => {
    let current = true;
    let created = "";
    loadFile(id)
      .then((blob) => {
        if (!current) return;
        if (blob) created = URL.createObjectURL(blob);
        setUrl(created || null);
      })
      .catch(() => current && setUrl(null));
    return () => {
      current = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [id]);
  const image = /\.(png|jpe?g)$/i.test(fileName);
  return (
    <div className="document-preview">
      {url && image ? (
        // eslint-disable-next-line @next/next/no-img-element -- local file
        <img src={url} alt={fileName} />
      ) : (
        <FileText size={34} />
      )}
      <span>{fileName}</span>
      {url ? (
        <div className="heading-actions">
          <a className="outline-link" href={url} target="_blank" rel="noreferrer">
            <ExternalLink size={16} />
            Open file
          </a>
          <a className="outline-link" href={url} download={fileName}>
            <Download size={16} />
            Download
          </a>
        </div>
      ) : (
        url === null && (
          <small>File not stored in this browser. Only its details were saved.</small>
        )
      )}
    </div>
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
      <FilePreview id={document.id} fileName={document.fileName} />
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
        description="The file is stored only in this browser."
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
        description="This permanently deletes the document and its file."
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

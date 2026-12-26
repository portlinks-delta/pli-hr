export const DOCUMENT_CATEGORIES = [
  "ID proof",
  "Professional document",
  "Letter",
  "Other",
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

/** A document's details. The file itself is not kept until there is a backend. */
export type EmployeeDocument = {
  id: string;
  employeeId: string;
  category: DocumentCategory;
  description: string;
  fileName: string;
  size: number;
  uploadedOn: string;
};

export const MAX_DOCUMENT_SIZE = 5 * 1024 * 1024;
export const DOCUMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png";

export function documentFileError(file: { name: string; size: number }) {
  if (!/\.(pdf|jpe?g|png)$/i.test(file.name))
    return "Choose a PDF, JPG or PNG file.";
  if (file.size === 0) return "This file is empty. Choose another file.";
  if (file.size > MAX_DOCUMENT_SIZE) return "Choose a file of 5 MB or less.";
  return "";
}

export function fileSizeLabel(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function isEmployeeDocument(value: unknown): value is EmployeeDocument {
  if (!value || typeof value !== "object") return false;
  const d = value as Record<string, unknown>;
  return (
    typeof d.id === "string" &&
    !!d.id &&
    typeof d.employeeId === "string" &&
    DOCUMENT_CATEGORIES.includes(d.category as DocumentCategory) &&
    typeof d.description === "string" &&
    d.description.length <= 150 &&
    typeof d.fileName === "string" &&
    typeof d.size === "number" &&
    !documentFileError({ name: d.fileName, size: d.size }) &&
    typeof d.uploadedOn === "string"
  );
}

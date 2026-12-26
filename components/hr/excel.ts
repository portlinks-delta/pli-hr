import { toast } from "sonner";
import { buildExcel, type SheetRows } from "@/lib/hr";

/** Downloads rows as an Excel file. */
export async function downloadExcel(filename: string, rows: SheetRows) {
  try {
    const content = await buildExcel(rows);
    const url = URL.createObjectURL(
      new Blob([content], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    toast.error("The Excel file could not be created. Please try again.");
  }
}

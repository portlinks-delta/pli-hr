import { importTable, parseCSV, type ImportTable } from "./bulk-import.ts";

export type SheetRows = (string | number)[][];

/** File types the import accepts. Excel is the standard; CSV still works. */
export const IMPORT_ACCEPT = ".xlsx,.xls,.xlsm,.csv,.txt";
const EXCEL_FILE = /\.(xlsx|xls|xlsm)$/i;
const TEXT_FILE = /\.(csv|txt)$/i;
export const isImportFile = (name: string) =>
  EXCEL_FILE.test(name) || TEXT_FILE.test(name);

// The Excel library is large, so it is only loaded on the first import or export.
const loadExcel = () => import("xlsx");

/** Builds an .xlsx file. Numbers stay numbers; text is never run as a formula. */
export async function buildExcel(rows: SheetRows): Promise<ArrayBuffer> {
  const XLSX = await loadExcel();
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const columns = Math.max(0, ...rows.map((r) => r.length));
  sheet["!cols"] = Array.from({ length: columns }, (_, c) => ({
    wch: Math.min(
      40,
      rows.reduce((w, r) => Math.max(w, String(r[c] ?? "").length + 2), 8),
    ),
  }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Sheet1");
  return XLSX.write(book, { bookType: "xlsx", type: "array", compression: true });
}

/** Turns an Excel date/time number into the text the importers read. */
function dateText(serial: number, date1904: boolean) {
  const seconds = Math.round(serial * 86400);
  const days = Math.floor(seconds / 86400);
  const rest = seconds - days * 86400;
  const two = (n: number) => String(n).padStart(2, "0");
  const time = [Math.floor(rest / 3600), Math.floor(rest / 60) % 60, rest % 60]
    .map(two)
    .join(":");
  if (days === 0) return time;
  const day = new Date(
    Date.UTC(1899, 11, 30) + (days + (date1904 ? 1462 : 0)) * 864e5,
  )
    .toISOString()
    .slice(0, 10);
  return rest ? `${day} ${time}` : day;
}

/** Reads an Excel file (first visible sheet with data) or a CSV file. */
export async function readImportFile(
  name: string,
  content: ArrayBuffer,
): Promise<ImportTable> {
  if (TEXT_FILE.test(name)) return parseCSV(new TextDecoder().decode(content));
  const XLSX = await loadExcel();
  // `raw` keeps text as typed when an ".xls" is really a web page or text file.
  const book = XLSX.read(content, {
    type: "array",
    dense: true,
    cellNF: true,
    raw: true,
  });
  const date1904 = !!book.Workbook?.WBProps?.date1904;
  for (const [i, sheetName] of book.SheetNames.entries()) {
    if (book.Workbook?.Sheets?.[i]?.Hidden) continue;
    const records: { cells: string[]; line: number }[] = [];
    // Sparse on purpose: forEach skips the empty rows of a formatted sheet.
    (book.Sheets[sheetName]["!data"] ?? []).forEach((row, r) => {
      const cells: string[] = [];
      row?.forEach((cell, c) => {
        if (cell.v === undefined || cell.v === null) return;
        const format = String(cell.z ?? "");
        cells[c] =
          cell.t === "n"
            ? XLSX.SSF.is_date(format)
              ? dateText(Number(cell.v), date1904)
              : // "007" and "12%" mean what they show, not the number behind them.
                /^0+$|%/.test(format)
                ? XLSX.utils.format_cell(cell)
                : String(Number(Number(cell.v).toPrecision(15)))
            : cell.t === "e"
              ? (cell.w ?? "#ERROR")
              : String(cell.v);
      });
      records.push({ cells: Array.from(cells, (c) => c ?? ""), line: r + 1 });
    });
    const table = importTable(records);
    if (table.headers.length) return table;
  }
  return { headers: [], rows: [], lines: [] };
}

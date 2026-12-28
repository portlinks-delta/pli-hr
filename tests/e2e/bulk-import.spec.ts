import { readFile } from "node:fs/promises";
import * as XLSX from "xlsx";
import { test, expect } from "@playwright/test";

const rows = [
  ["Employee number", "Name", "Email", "Department", "Job title", "Location", "Joining date", "Basic salary"],
  ["EMP-950", "Bulk Person", "bulk.person@example.com", "Logistics", "Driver", "Pune", "01/04/2026", 30000],
  ["EMP-951", "Bad Date", "bad@example.com", "", "", "", "32/13/2026", 1000],
];
const files = {
  "team.xlsx": XLSX.write({ SheetNames: ["Team"], Sheets: { Team: XLSX.utils.aoa_to_sheet(rows) } }, { bookType: "xlsx", type: "buffer" }) as Buffer,
  "team.csv": Buffer.from(rows.map((r) => r.join(",")).join("\n")),
};
for (const [name, buffer] of Object.entries(files))
  test(`employees can be bulk imported from ${name}`, async ({ page }) => {
    await page.goto("/employees");
    await page.getByRole("button", { name: "Import", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Import employees")).toBeVisible();
    const input = dialog.getByLabel("Excel file to import");
    await input.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("x") });
    await expect(page.getByText("Choose an Excel file (.xlsx or .xls) or a CSV file.")).toBeVisible();
    await input.setInputFiles({ name, mimeType: "application/octet-stream", buffer });
    await expect(dialog.getByText("1 to add")).toBeVisible();
    await expect(dialog.getByText("1 errors")).toBeVisible();
    await dialog.getByRole("button", { name: "Import 1 record" }).click();
    await expect(page.getByText(/Import complete: 1 added/)).toBeVisible();
    await page.getByRole("textbox", { name: /Search/ }).fill("Bulk Person");
    await expect(page.getByText("Bulk Person").first()).toBeVisible();
  });

test("every export and template downloads as an Excel file", async ({ page }) => {
  const check = async (button: string) => {
    const event = page.waitForEvent("download");
    await page.getByRole("button", { name: button, exact: true }).click();
    const file = await event;
    expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
    const book = XLSX.read(await readFile((await file.path())!));
    expect(XLSX.utils.sheet_to_json(book.Sheets.Sheet1).length, button).toBeGreaterThan(0);
  };
  for (const [path, button] of [["/", "Export overview"], ["/people", "Export team"], ["/attendance", "Export day"], ["/payslips", "Export payslips"], ["/reports", "Export report"]]) {
    await page.goto(path);
    await check(button);
  }
  await page.goto("/people");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await check("Download template");
  await page.goto("/payroll");
  await check("Export Excel");
});

test("attendance and payroll pages offer bulk import", async ({ page }) => {
  await page.goto("/attendance");
  await page.getByRole("tab", { name: "Manual", exact: true }).click();
  await expect(page.getByRole("button", { name: "Import", exact: true })).toBeVisible();
  await page.goto("/payroll");
  await expect(page.getByRole("button", { name: "Import adjustments" })).toBeVisible();
});

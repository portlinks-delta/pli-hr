import { test, expect } from "@playwright/test";
import { choose } from "./helpers";

const file = (name: string, size = 2048) => ({ name, mimeType: "application/pdf", buffer: Buffer.alloc(size, 1) });

test("a document is saved for the chosen employee, filtered, viewed, and removed", async ({ page }) => {
  await page.goto("/documents");
  const main = page.getByRole("main");
  const employee = page.getByRole("combobox", { name: "Employee", exact: true });
  const input = page.getByLabel("Document file", { exact: true });
  const save = page.getByRole("button", { name: "Save document", exact: true });
  await expect(page.getByText("No documents yet", { exact: true })).toBeVisible();

  await save.click();
  await expect(page.getByText("Choose an employee.", { exact: true })).toBeVisible();
  await expect(page.getByText("Choose a file.", { exact: true })).toBeVisible();
  await input.setInputFiles(file("notes.exe"));
  await expect(page.getByText("Choose a PDF, JPG or PNG file.", { exact: true })).toBeVisible();
  await input.setInputFiles(file("big.pdf", 5 * 1024 * 1024 + 1));
  await expect(page.getByText("Choose a file of 5 MB or less.", { exact: true })).toBeVisible();

  const add = async (label: RegExp, category: string, description: string, name: string) => {
    await choose(employee, label);
    await choose(page.getByRole("combobox", { name: "Category", exact: true }), category);
    await page.getByRole("textbox", { name: "Description (optional)" }).fill(description);
    await input.setInputFiles(file(name));
    await save.click();
    await expect(main.getByRole("row").filter({ hasText: name })).toBeVisible();
  };
  await add(/^Aarav Sharma/, "ID proof", "Aadhaar card", "aadhaar.pdf");
  await add(/^Priya Mehta/, "Letter", "", "offer-letter.pdf");
  await page.reload();
  await expect(main.getByRole("row").filter({ hasText: "aadhaar.pdf" })).toContainText("Aarav Sharma");
  await expect(main.getByRole("row").filter({ hasText: "offer-letter.pdf" })).toContainText("Priya Mehta");

  await choose(page.getByRole("combobox", { name: "Filter by employee", exact: true }), "Aarav Sharma");
  await expect(main.getByRole("row").filter({ hasText: "offer-letter.pdf" })).toHaveCount(0);
  await page.getByRole("button", { name: "View aadhaar.pdf", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Aadhaar card");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("documents.png"), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("documents-mobile.png"), fullPage: true });

  await page.getByRole("button", { name: "Remove aadhaar.pdf", exact: true }).click();
  await page.getByRole("button", { name: "Remove document", exact: true }).click();
  await expect(main.getByRole("row").filter({ hasText: "aadhaar.pdf" })).toHaveCount(0);
  await expect(main.getByRole("row").filter({ hasText: "offer-letter.pdf" })).toBeVisible();
});

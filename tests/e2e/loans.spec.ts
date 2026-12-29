import { test, expect } from "@playwright/test";
import { lastMonth } from "../../lib/hr";
import { choose, chooseMonth } from "./helpers";

test("a loan is previewed, approved, deducted in payroll, and restored on reopening", async ({ page }) => {
  await page.goto("/payroll");
  // Last month's sample payroll is finalized. Reopen it so the EMI can be added.
  await page.getByRole("button", { name: "Reopen payroll", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reopen payroll", exact: true }).click();
  await expect(page.getByRole("button", { name: "Recalculate", exact: true })).toBeVisible();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Loans", exact: true }).click();
  await expect(page.getByText("No active loans", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add new loan", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Loan name", { exact: true }).fill("Personal");
  await dialog.getByLabel("Loan amount (INR)", { exact: true }).fill("12000");
  await dialog.getByLabel("Annual interest rate (%)", { exact: true }).fill("10");
  await dialog.getByLabel("Number of monthly EMIs", { exact: true }).fill("12");
  await chooseMonth(page, "First EMI month", lastMonth());
  const preview = dialog.getByRole("region", { name: "Loan preview" });
  await expect(preview).toContainText("₹13,200");
  await expect(preview).toContainText("₹1,100");
  await choose(dialog.getByRole("combobox", { name: "Monthly EMI date", exact: true }), "5th of every month");
  const schedule = dialog.getByRole("region", { name: "Repayment schedule" });
  await expect(schedule.getByRole("row")).toHaveCount(13);
  await expect(schedule.getByRole("row").nth(1)).toContainText(/5 \w+ \d{4}.*₹1,100.*₹12,100/);
  await schedule.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath("loan-schedule.png") });
  await choose(dialog.getByRole("combobox", { name: "Interest type", exact: true }), "Reducing balance");
  await expect(preview).toContainText("₹1,055");
  await choose(dialog.getByRole("combobox", { name: "Interest type", exact: true }), "Flat");
  await page.screenshot({ path: test.info().outputPath("loan-form.png") });
  await dialog.getByRole("button", { name: "Add to pending loans", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Choose an employee from the list.");
  // Typing narrows the shadcn list, then the match is picked from it.
  await dialog.getByRole("combobox", { name: "Employee", exact: true }).fill("aarav");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.screenshot({ path: test.info().outputPath("loan-employee.png") });
  await page.getByRole("option", { name: /^Aarav Sharma/ }).click();
  await dialog.getByRole("button", { name: "Add to pending loans", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole("button", { name: "Approve Personal for Aarav Sharma", exact: true }).click();
  await page.getByRole("button", { name: "Approve loan", exact: true }).click();
  const row = page.getByRole("main").getByRole("row").filter({ hasText: "Aarav Sharma" });
  await expect(row).toContainText("₹13,200");
  await expect(row).toContainText("Active");
  await page.screenshot({ path: test.info().outputPath("loans.png"), fullPage: true });

  // The employee sees the same loan in My Pay, and nobody else's.
  await page.goto("/my-pay?tab=loans");
  const picker = page.getByRole("combobox", { name: "Preview as employee", exact: true });
  await choose(picker, /^Aarav Sharma/);
  await expect(page.getByRole("main").getByRole("row").filter({ hasText: "Personal" })).toContainText("₹1,100");
  await page.getByRole("button", { name: "View loan Personal", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Outstanding");
  await expect(page.getByRole("dialog")).toContainText("5th of every month");
  await expect(page.getByRole("dialog").getByRole("region", { name: "Repayment schedule" }).getByRole("row")).toHaveCount(13);
  await page.screenshot({ path: test.info().outputPath("my-loans.png"), fullPage: true });
  await page.keyboard.press("Escape");
  await choose(picker, /^Priya Mehta/);
  await expect(page.getByText("No loans", { exact: true })).toBeVisible();

  await page.goto("/payroll");
  await page.getByRole("button", { name: "Recalculate", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Replace draft amounts", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Review payroll for Aarav Sharma", exact: true }).click();
  await expect(page.getByLabel("Loan EMI: Personal amount", { exact: true })).toHaveValue("1100");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Finalize payroll", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Finalize payroll", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reopen payroll", exact: true })).toBeVisible();

  await page.goto("/loans");
  await expect(row).toContainText("₹12,100");
  await expect(row).toContainText("11");
  await expect(page.getByRole("button", { name: /^Remove Personal/ })).toHaveCount(0);
  await page.getByRole("button", { name: "View Personal for Aarav Sharma", exact: true }).click();
  const paidRow = page.getByRole("dialog").getByRole("region", { name: "Repayment schedule" }).getByRole("row").nth(1);
  await expect(paidRow.getByRole("cell", { name: "Paid", exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await paidRow.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath("loan-view-mobile.png") });
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("loans-mobile.png"), fullPage: true });
  await page.getByRole("button", { name: "Add new loan", exact: true }).click();
  await page.screenshot({ path: test.info().outputPath("loan-form-mobile.png") });
  await page.setViewportSize({ width: 1440, height: 1050 });

  await page.goto("/payroll");
  await page.getByRole("button", { name: "Reopen payroll", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reopen payroll", exact: true }).click();
  await expect(page.getByRole("button", { name: "Recalculate", exact: true })).toBeVisible();
  await page.goto("/loans");
  await expect(row).toContainText("₹13,200");
});

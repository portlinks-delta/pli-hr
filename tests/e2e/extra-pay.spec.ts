import { test, expect, type Page } from "@playwright/test";
import { lastMonth } from "../../lib/hr";
import { choose, chooseMonth } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const row = (page: Page) => main(page).getByRole("row").filter({ hasText: "Aarav Sharma" });
async function pickAarav(page: Page) {
  await page.getByRole("dialog").getByRole("combobox", { name: "Employee", exact: true }).fill("aarav");
  await page.getByRole("option", { name: /^Aarav Sharma/ }).click();
}
async function reopen(page: Page) {
  await page.goto("/payroll");
  await page.getByRole("button", { name: "Reopen payroll", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reopen payroll", exact: true }).click();
  await expect(page.getByRole("button", { name: "Recalculate", exact: true })).toBeVisible();
}
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test("a claim, an advance and a one-time payment go through payroll", async ({ page }) => {
  await reopen(page);

  // The employee sends a claim with its bill.
  await page.goto("/my-pay?tab=reimbursements");
  await choose(page.getByRole("combobox", { name: "Preview as employee", exact: true }), /^Aarav Sharma/);
  await page.getByRole("button", { name: "New claim", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (INR)", { exact: true }).fill("1500");
  await dialog.getByRole("button", { name: "Send claim", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Attach the bill.");
  await page.getByLabel("Bill file", { exact: true }).setInputFiles({ name: "taxi.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(2048, 1) });
  await page.screenshot({ path: test.info().outputPath("claim-form.png") });
  await dialog.getByRole("button", { name: "Send claim", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(main(page).getByRole("row").filter({ hasText: "Travel" })).toContainText("Pending");
  await page.setViewportSize({ width: 390, height: 844 });
  await fits(page);
  await page.screenshot({ path: test.info().outputPath("my-claims-mobile.png"), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1050 });

  // HR is notified, opens the bill, and approves it for last month.
  await page.getByRole("button", { name: "Notifications", exact: true }).click();
  await page.getByRole("link", { name: /Travel reimbursement/ }).click();
  await expect(page).toHaveURL(/\/reimbursements$/);
  await page.getByRole("button", { name: /^View Travel of ₹1,500 for Aarav Sharma/ }).click();
  await expect(dialog.getByRole("link", { name: "Download", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Approve Travel of/ }).click();
  await chooseMonth(page, "Pay in payroll for", lastMonth());
  await dialog.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(row(page)).toContainText("Approved");

  await page.goto("/advance-salary");
  await page.getByRole("button", { name: "Add salary advance", exact: true }).click();
  await dialog.getByLabel("Amount (INR)", { exact: true }).fill("10000");
  await dialog.getByLabel("Recover in how many months", { exact: true }).fill("3");
  await expect(dialog).toContainText("₹3,334 × 3");
  await chooseMonth(page, "Recover from", lastMonth());
  await dialog.getByRole("button", { name: "Add as pending", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Choose an employee from the list.");
  await pickAarav(page);
  await page.screenshot({ path: test.info().outputPath("advance-form.png") });
  await dialog.getByRole("button", { name: "Add as pending", exact: true }).click();
  await page.getByRole("button", { name: /^Approve advance of/ }).click();
  await dialog.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(row(page)).toContainText("Active");

  await page.goto("/one-time-payment");
  await page.getByRole("button", { name: "Add one-time payment", exact: true }).click();
  await pickAarav(page);
  await dialog.getByLabel("Amount (INR)", { exact: true }).fill("5000");
  await chooseMonth(page, "Pay in payroll for", lastMonth());
  await dialog.getByRole("button", { name: "Add as pending", exact: true }).click();
  await page.getByRole("button", { name: /^Approve Incentive of/ }).click();
  await dialog.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(row(page)).toContainText("Approved");

  await page.goto("/payroll");
  await page.getByRole("button", { name: "Recalculate", exact: true }).click();
  await dialog.getByRole("button", { name: "Replace draft amounts", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Review payroll for Aarav Sharma", exact: true }).click();
  await expect(page.getByLabel("Reimbursement: Travel amount", { exact: true })).toHaveValue("1500");
  await expect(page.getByLabel("Salary advance recovery amount", { exact: true })).toHaveValue("3334");
  await expect(page.getByLabel("One-time payment: Incentive amount", { exact: true })).toHaveValue("5000");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Finalize payroll", exact: true }).click();
  await dialog.getByRole("button", { name: "Finalize payroll", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reopen payroll", exact: true })).toBeVisible();

  for (const [path, text] of [["/reimbursements", "Paid"], ["/advance-salary", "₹6,666"], ["/one-time-payment", "Paid"]]) {
    await page.goto(path);
    await expect(row(page)).toContainText(text);
    await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath(`${path.slice(1)}.png`), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await fits(page);
    await page.setViewportSize({ width: 1440, height: 1050 });
  }
  await page.getByRole("button", { name: "Switch to dark mode", exact: true }).click();
  await page.goto("/advance-salary");
  await page.screenshot({ path: test.info().outputPath("advance-dark.png"), fullPage: true });
  await page.goto("/my-pay?tab=advances");
  await expect(main(page).getByRole("row").filter({ hasText: "Active" })).toContainText("₹6,666");

  await reopen(page);
  await page.goto("/reimbursements");
  await expect(row(page)).toContainText("Approved");
});

test("a rejected claim shows its reason to the employee", async ({ page }) => {
  await page.goto("/reimbursements");
  await page.getByRole("button", { name: "Add reimbursement", exact: true }).click();
  await pickAarav(page);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (INR)", { exact: true }).fill("900");
  await page.getByLabel("Bill file", { exact: true }).setInputFiles({ name: "notes.exe", mimeType: "application/octet-stream", buffer: Buffer.alloc(10, 1) });
  await expect(dialog.getByRole("alert")).toHaveText("Choose a PDF, JPG or PNG file.");
  await page.getByLabel("Bill file", { exact: true }).setInputFiles({ name: "food.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(2048, 1) });
  await dialog.getByRole("button", { name: "Add as pending", exact: true }).click();
  await page.getByRole("button", { name: /^Reject Travel of/ }).click();
  await dialog.getByLabel("Reason (optional)", { exact: true }).fill("Bill is not readable");
  await dialog.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(row(page)).toContainText("Rejected");
  await page.goto("/my-pay?tab=reimbursements");
  await choose(page.getByRole("combobox", { name: "Preview as employee", exact: true }), /^Aarav Sharma/);
  await page.getByRole("button", { name: /^View Travel of/ }).click();
  await expect(dialog).toContainText("Bill is not readable");
});

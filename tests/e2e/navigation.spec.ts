import { test, expect } from "@playwright/test";
import { choose } from "./helpers";

test("grouped sidebar, breadcrumb, and old addresses work", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByText("My space", { exact: true })).toBeVisible();
  await expect(nav.getByText("Admin", { exact: true })).toBeVisible();
  for (const name of ["Dashboard", "My Pay", "My Attendance", "My Documents", "People", "Documents", "Run Payroll", "Loans", "Advance Salary", "Reimbursements", "One-time Payment", "Payslips", "Reports", "Company"])
    await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  // Attendance carries the count of pending requests in its name, e.g. "Attendance 2".
  await expect(nav.getByRole("link", { name: /^Attendance( \d+)?$/ })).toBeVisible();

  await nav.getByRole("link", { name: "Run Payroll", exact: true }).click();
  await expect(page.locator(".topbar-breadcrumb")).toContainText("Pay Employees");
  await expect(page.locator(".topbar-breadcrumb")).toContainText("Run Payroll");

  await page.goto("/employees");
  await expect(page).toHaveURL(/\/people$/);
  await expect(page.getByRole("heading", { name: "People", exact: true })).toBeVisible();
  await page.goto("/leave");
  await expect(page).toHaveURL(/\/attendance\?tab=leave$/);
  await expect(page.getByRole("heading", { name: "Leave", exact: true })).toBeVisible();
});

test("attendance tabs switch between daily, calendar, and leave", async ({ page }) => {
  await page.goto("/attendance");
  const tabs = page.getByRole("tablist", { name: "Attendance views" });
  await expect(tabs.getByRole("tab", { name: "Daily", exact: true })).toHaveAttribute("aria-selected", "true");
  await tabs.getByRole("tab", { name: "Calendar", exact: true }).click();
  await expect(page).toHaveURL(/tab=calendar/);
  await expect(page.getByRole("heading", { name: "Calendar", exact: true })).toBeVisible();
  await tabs.getByRole("tab", { name: "Leave", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Leave", exact: true })).toBeVisible();
  await tabs.getByRole("tab", { name: "Daily", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Attendance", exact: true })).toBeVisible();
});

test("my space previews one employee's pay and attendance", async ({ page }) => {
  await page.goto("/my-pay");
  const picker = page.getByRole("combobox", { name: "Preview as employee", exact: true });
  const first = await picker.textContent();
  await expect(page.getByRole("button", { name: /^View payslip for / }).first()).toBeVisible();
  await choose(picker, 1);
  await expect(page).toHaveURL(/employee=/);
  await expect(picker).not.toHaveText(first!);
  await page.getByRole("tab", { name: "Salary", exact: true }).click();
  await expect(page.getByText("Salary structure", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/employee=.*tab=salary|tab=salary.*employee=/);

  await page.goto("/my-attendance");
  await expect(page.getByRole("grid")).toBeVisible();
  await choose(page.getByRole("combobox", { name: "Attendance month", exact: true }), 1);
  await expect(page).toHaveURL(/month=\d{4}-\d{2}/);
  await expect(page.getByRole("gridcell").first()).toBeVisible();
});

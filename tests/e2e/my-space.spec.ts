import { test, expect, type Page } from "@playwright/test";
import { choose } from "./helpers";

// A fixed Wednesday, so the sample data always has earlier working days.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-06-17T12:00:00"));
});

const nav = (page: Page, name: string | RegExp) =>
  page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name, exact: true });
const picker = (page: Page) =>
  page.getByRole("combobox", { name: "Preview as employee", exact: true });
const main = (page: Page) => page.getByRole("main");
const attendanceLink = /^Attendance( \d+)?$/;

/** Picks the employee and waits for the page to switch to them. */
async function preview(page: Page, name: string) {
  await choose(picker(page), new RegExp(`^${name}`));
  await expect(picker(page)).toContainText(name);
}

/** Sends a correction for a day and returns its row in "My requests". */
async function request(page: Page, day: string, remarks: string) {
  await page.getByRole("button", { name: `Change attendance for ${day}`, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await choose(dialog.getByRole("combobox", { name: "Requested status", exact: true }), "Remote");
  await dialog.getByLabel("Requested check in", { exact: true }).fill("10:05");
  await dialog.getByLabel("Requested check out", { exact: true }).fill("17:35");
  await dialog.getByLabel("Remarks", { exact: true }).fill(remarks);
  await page.screenshot({ path: test.info().outputPath("change-attendance.png") });
  await dialog.getByRole("button", { name: "Send request", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  return main(page).getByRole("row").filter({ has: page.getByRole("checkbox", { name: `Select request for ${day}` }) });
}

test("a correction is sent, approved by HR, and only then changes attendance", async ({ page }) => {
  await page.goto("/my-attendance");
  await preview(page, "Priya Mehta");
  const edit = page.getByRole("button", { name: /^Change attendance for .*16.*Jun/ });
  const day = (await edit.getAttribute("aria-label"))!.replace("Change attendance for ", "");
  const dayRow = main(page).getByRole("row").filter({ has: edit });
  await expect(dayRow).not.toContainText("5:35 PM");

  await expect(await request(page, day, "Forgot to punch out")).toContainText("Pending");
  await expect(dayRow).toContainText("Waiting for approval");
  await expect(dayRow).not.toContainText("5:35 PM");
  await expect(edit).toBeDisabled();
  await expect(page.getByRole("gridcell").filter({ hasText: /^16/ })).toContainText("Waiting");
  await page.screenshot({ path: test.info().outputPath("my-attendance.png"), fullPage: true });

  await page.getByRole("button", { name: /notification/i }).click();
  await page.getByRole("link", { name: /Priya Mehta.*Attendance on/ }).click();
  await expect(page.getByRole("heading", { name: "Attendance requests", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Requests (1)", exact: true })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await page.screenshot({ path: test.info().outputPath("admin-requests.png"), fullPage: true });
  await page.getByRole("button", { name: `Approve Priya Mehta for ${day}`, exact: true }).click();
  await page.screenshot({ path: test.info().outputPath("admin-approve.png") });
  await page.getByRole("dialog").getByRole("button", { name: "Approve request", exact: true }).click();
  await expect(page.getByText("No requests in this view", { exact: true })).toBeVisible();

  // The chosen employee is still selected on returning to My Space.
  await nav(page, "My Attendance").click();
  await expect(picker(page)).toContainText("Priya Mehta");
  await expect(dayRow).toContainText("Remote");
  await expect(dayRow).toContainText("5:35 PM");
  await expect(dayRow).toContainText("Forgot to punch out");
  // Another employee sees none of these requests.
  await preview(page, "Aarav Sharma");
  await expect(page.getByText("My requests", { exact: true })).toHaveCount(0);
});

test("requests can be withdrawn, rejected, or ask for deletion", async ({ page }) => {
  await page.goto("/my-attendance");
  await preview(page, "Priya Mehta");
  const edit = page.getByRole("button", { name: /^Change attendance for .*16.*Jun/ });
  const day = (await edit.getAttribute("aria-label"))!.replace("Change attendance for ", "");

  const withdraw = page.getByRole("button", { name: "Withdraw selected", exact: true });
  await request(page, day, "Mistake");
  await expect(withdraw).toBeDisabled();
  await page.getByRole("checkbox", { name: `Select request for ${day}` }).click();
  await withdraw.click();
  await expect(page.getByText("My requests", { exact: true })).toHaveCount(0);
  await expect(edit).toBeEnabled();

  await edit.click();
  await page.getByRole("dialog").getByRole("button", { name: "Request deletion", exact: true }).click();
  await nav(page, attendanceLink).click();
  await page.getByRole("tab", { name: /^Requests/ }).click();
  await expect(main(page).getByRole("row").filter({ hasText: "Priya Mehta" })).toContainText("Delete attendance");
  await page.getByRole("button", { name: `Reject Priya Mehta for ${day}`, exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reject request", exact: true }).click();
  await expect(page.getByText("No requests in this view", { exact: true })).toBeVisible();
  await nav(page, "My Attendance").click();
  const dayRow = main(page).getByRole("row").filter({ has: edit });
  await expect(main(page).getByRole("row").filter({ hasText: "Rejected" })).toHaveCount(1);
  await expect(dayRow).not.toContainText("Unmarked");
});

test("leave is requested in My Space and approved in Admin", async ({ page }) => {
  await page.goto("/my-attendance?tab=leave");
  await preview(page, "Priya Mehta");
  const apply = page.getByRole("button", { name: "Apply for leave", exact: true });
  await apply.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("combobox", { name: "Employee", exact: true })).toHaveCount(0);
  await dialog.getByRole("textbox").last().fill("Family function");
  await page.screenshot({ path: test.info().outputPath("apply-leave.png") });
  await dialog.getByRole("button", { name: /submit|request|save/i }).last().click();
  await expect(dialog).toHaveCount(0);
  const row = main(page).getByRole("row").filter({ hasText: "Family function" });
  await expect(row).toContainText("Pending");
  await row.getByRole("button", { name: /^Withdraw leave/ }).click();
  await expect(row).toContainText("Cancelled");

  await apply.click();
  await dialog.getByRole("textbox").last().fill("Doctor visit");
  await dialog.getByRole("button", { name: /submit|request|save/i }).last().click();
  await expect(dialog).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("my-leave.png"), fullPage: true });
  await nav(page, attendanceLink).click();
  // My Attendance has a Leave tab too, so name the admin tabs.
  await page.getByRole("tablist", { name: "Attendance views" }).getByRole("tab", { name: "Leave", exact: true }).click();
  await main(page).getByRole("row").filter({ hasText: "Doctor visit" }).getByRole("button", { name: "Approve Priya Mehta", exact: true }).click();
  await expect(main(page).getByRole("row").filter({ hasText: "Doctor visit" })).toContainText("Approved");
  await nav(page, "My Attendance").click();
  await expect(page.getByRole("gridcell").filter({ hasText: /^17/ })).toContainText("Leave");
  await expect(page.getByRole("button", { name: /^Change attendance for .*17.*Jun/ })).toBeDisabled();
});

test("my documents shows and adds only the chosen employee's files, and fits a phone", async ({ page }) => {
  await page.goto("/my-documents");
  await preview(page, "Priya Mehta");
  await page.getByLabel("Document file", { exact: true }).setInputFiles({ name: "pan.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(2048, 1) });
  await page.getByRole("button", { name: "Save document", exact: true }).click();
  const row = main(page).getByRole("row").filter({ hasText: "pan.pdf" });
  await expect(row).toBeVisible();
  await expect(page.getByRole("button", { name: /^Remove/ })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("my-documents.png"), fullPage: true });
  await nav(page, "Documents").click();
  await expect(row).toContainText("Priya Mehta");
  await nav(page, "My Documents").click();
  await expect(row).toBeVisible();
  await preview(page, "Aarav Sharma");
  await expect(page.getByText("No documents yet", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Switch to dark mode", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/my-attendance", "/my-attendance?tab=leave", "/my-documents", "/my-pay?tab=loans", "/attendance?tab=requests"]) {
    await page.goto(path);
    await expect(page.getByRole("tablist").or(picker(page)).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: test.info().outputPath(`mobile${path.replace(/\W+/g, "-")}.png`), fullPage: true });
  }
});

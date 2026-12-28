import { test, expect, type Page } from "@playwright/test";
import { seedData, today, lastMonth } from "../../lib/hr";
import { choose } from "./helpers";

type Data = ReturnType<typeof seedData>;
const saved = (page: Page): Promise<Data> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("pli-hr-demo-v3")!));
/** Starts from the given data, but keeps changes across page loads. */
async function start(page: Page, data: Data) {
  await page.addInitScript((d) => {
    if (!localStorage.getItem("pli-hr-demo-v3"))
      localStorage.setItem("pli-hr-demo-v3", JSON.stringify(d));
  }, data);
}
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test("an employee checks in and out, moves between months, and applies for leave", async ({ page }) => {
  const data = seedData();
  data.config.attendance.mode = "manual";
  data.config.attendance.workdays = [0, 1, 2, 3, 4, 5, 6];
  data.events = [];
  data.leaves = [];
  data.attendance = data.attendance.filter((a) => a.date !== today());
  await start(page, data);
  await page.goto("/my-attendance");
  await page.getByRole("button", { name: "Check in", exact: true }).click();
  await expect(page.getByText(/Not checked out yet/)).toBeVisible();
  await page.getByRole("button", { name: "Check out", exact: true }).click();
  await expect(page.getByText(/Checked out at/)).toBeVisible();
  const record = (await saved(page)).attendance.find((a) => a.date === today())!;
  expect(record.checkIn).toMatch(/^\d\d:\d\d$/);
  expect(record.checkOut! >= record.checkIn!).toBe(true);

  await page.getByRole("button", { name: "Previous month", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`month=${lastMonth()}`));
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(page.getByRole("button", { name: "Next month", exact: true })).toBeDisabled();
  await page.screenshot({ path: "artifacts/feature-my-attendance.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "Apply leave", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Apply for leave" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("My leave requests", { exact: true })).toBeVisible();
});

test("uploaded files can be opened after a reload and are deleted with the document", async ({ page }) => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.goto("/documents");
  await choose(page.getByRole("combobox", { name: "Employee", exact: true }), /^Aarav Sharma/);
  await page.getByLabel("Document file", { exact: true }).setInputFiles([
    { name: "photo.png", mimeType: "image/png", buffer: png },
    { name: "letter.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") },
  ]);
  await page.getByRole("button", { name: "Save documents", exact: true }).click();
  await expect(page.getByText("2 documents saved.", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "View photo.png", exact: true }).click();
  const image = page.getByRole("img", { name: "photo.png", exact: true });
  await expect(image).toBeVisible();
  expect(await image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "View letter.pdf", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("letter.pdf");
  await page.keyboard.press("Escape");

  const stored = () =>
    page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const open = indexedDB.open("pli-hr-files", 1);
          open.onsuccess = () => {
            const count = open.result.transaction("files").objectStore("files").count();
            count.onsuccess = () => { open.result.close(); resolve(count.result); };
          };
        }),
    );
  expect(await stored()).toBe(2);
  await page.getByRole("button", { name: "Remove photo.png", exact: true }).click();
  await page.getByRole("button", { name: "Remove document", exact: true }).click();
  await expect.poll(stored).toBe(1);
  await page.goto("/people?search=Aarav");
  await page.getByRole("button", { name: "Delete Aarav Sharma", exact: true }).click();
  await page.getByRole("button", { name: "Delete employee", exact: true }).click();
  await expect.poll(stored).toBe(0);
});

test("a draft employee is completed as part-time with pay filled from CTC", async ({ page }) => {
  await page.goto("/settings?tab=payroll");
  await page.getByRole("spinbutton", { name: "HRA value", exact: true }).fill("40");
  await page.getByRole("button", { name: "Save CTC structure", exact: true }).click();
  await expect(page.getByText(/add up to 115%/)).toBeVisible();
  await page.getByRole("spinbutton", { name: "HRA value", exact: true }).fill("25");
  await page.getByRole("button", { name: "Save CTC structure", exact: true }).click();
  await expect(page.getByText("CTC structure saved. Current salaries are unchanged.", { exact: true })).toBeVisible();
  await page.screenshot({ path: "artifacts/feature-ctc.png", fullPage: true });

  await page.goto("/people");
  await page.getByRole("button", { name: "Add employee", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Full name", exact: true }).fill("Draft Person");
  await dialog.getByRole("button", { name: "Save as draft", exact: true }).click();
  await page.getByRole("tab", { name: "Drafts (1)", exact: true }).click();
  await page.getByRole("button", { name: "Continue Draft Person", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Work email", exact: true }).fill("draft@pli.example");
  await choose(dialog.getByRole("combobox", { name: "Employment type", exact: true }), "Part-time");
  await dialog.getByRole("spinbutton", { name: "Annual CTC", exact: true }).fill("600000");
  await dialog.getByRole("button", { name: "Fill from CTC", exact: true }).click();
  await expect(dialog.getByRole("spinbutton", { name: "Basic salary", exact: true })).toHaveValue("25000");
  await expect(dialog.getByRole("spinbutton", { name: "HRA value", exact: true })).toHaveValue("12500");
  await page.screenshot({ path: "artifacts/feature-employee-form.png" });
  await dialog.getByRole("button", { name: "Add employee", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Drafts (0)", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Part-time (1)", exact: true }).click();
  await expect(page.getByText("Draft Person", { exact: true })).toBeVisible();
  const person = (await saved(page)).employees.find((e) => e.name === "Draft Person")!;
  expect(person.salary + person.allowance).toBe(50000);

  await page.getByRole("tab", { name: /^Active/ }).click();
  await expect(page.getByRole("main").getByRole("row")).toHaveCount(11);
  await choose(page.getByRole("combobox", { name: "Rows per page", exact: true }), "25 rows");
  await expect(page.getByRole("main").getByRole("row")).toHaveCount(26);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await fits(page)).toBe(true);
});

test("KYC and an organization ID are saved with the company", async ({ page }) => {
  await page.goto("/company");
  await expect(page.getByText("Not set (disabled)", { exact: true })).toHaveCount(4);
  await page.getByRole("checkbox", { name: "Professional Tax (PT)", exact: true }).check();
  await expect(page.getByText("Enabled", { exact: true })).toBeVisible();
  await page.getByLabel("PT registration number", { exact: true }).fill("PT-123");
  await choose(page.getByRole("combobox", { name: "KYC status", exact: true }), "Verified");
  await page.getByRole("button", { name: "Save settings", exact: true }).click();
  const org = page.getByRole("textbox", { name: "Org ID", exact: true });
  await expect(org).toHaveValue(/^\d{6}$/);
  const id = await org.inputValue();
  await page.reload();
  await expect(org).toHaveValue(id);
  await expect(page.getByRole("combobox", { name: "KYC status", exact: true })).toContainText("Verified");
  await page.getByRole("button", { name: "Save settings", exact: true }).click();
  await expect(org).toHaveValue(id);
  await page.screenshot({ path: "artifacts/feature-company.png", fullPage: true });
});

async function actAs(page: Page, name: RegExp) {
  await choose(page.getByRole("combobox", { name: "Preview as employee", exact: true }), name);
}

test("two levels approve a payroll before it is finalized", async ({ page }) => {
  await page.goto("/approvals");
  await expect(page.getByText("No workflow found", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Create workflow", exact: true }).click();
  await page.getByRole("tab", { name: "Finalize Payroll", exact: true }).click();
  await page.getByRole("button", { name: "Save workflow", exact: true }).click();
  await expect(page.getByText("Level 1: add an active approver.", { exact: true })).toBeVisible();
  const add = async (level: number, name: string) => {
    await page.getByRole("combobox", { name: `Level ${level} approvers`, exact: true }).fill(name);
    await page.getByRole("option", { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole("button", { name: `Remove ${name} from level ${level}`, exact: true })).toBeVisible();
  };
  await add(1, "Priya Mehta");
  await page.getByRole("button", { name: "Add level", exact: true }).click();
  await add(2, "Rohan Kapoor");
  await page.getByRole("button", { name: "Save workflow", exact: true }).click();
  await expect(page.getByText("Finalize Payroll workflow saved. It applies to new requests.", { exact: true })).toBeVisible();
  await page.screenshot({ path: "artifacts/feature-workflow.png", fullPage: true });

  await page.goto("/payroll");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Reopen payroll", exact: true }).click();
  await dialog.getByRole("button", { name: "Reopen payroll", exact: true }).click();
  await page.getByRole("button", { name: "Recalculate", exact: true }).click();
  await dialog.getByRole("button", { name: "Replace draft amounts", exact: true }).click();
  await page.getByRole("button", { name: "Send for approval", exact: true }).first().click();
  await dialog.getByRole("button", { name: "Send for approval", exact: true }).click();
  await expect(page.getByText(/waiting for final approval/)).toBeVisible();
  const status = async () => (await saved(page)).payrolls.find((p) => p.month === lastMonth())!.status;

  await page.getByRole("link", { name: "Open approvals", exact: true }).click();
  await actAs(page, /^Rohan Kapoor/);
  await expect(page.getByText("No requests in this view", { exact: true })).toBeVisible();
  await actAs(page, /^Priya Mehta/);
  await page.getByRole("button", { name: /^Open Finalize Payroll/ }).click();
  await page.screenshot({ path: "artifacts/feature-approval.png" });
  await dialog.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(await status()).toBe("Draft");
  await actAs(page, /^Rohan Kapoor/);
  await page.getByRole("button", { name: /^Open Finalize Payroll/ }).click();
  await dialog.getByRole("button", { name: "Approve", exact: true }).click();
  await expect.poll(status).toBe("Finalized");
  await page.getByRole("tab", { name: "Completed by me", exact: true }).click();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await page.screenshot({ path: "artifacts/feature-approvals.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await fits(page)).toBe(true);
});

test("payroll edits and salary changes wait for approval", async ({ page }) => {
  const data = seedData();
  const levels = [{ approverIds: [data.employees[1].id], min: 1 }];
  data.config.workflows = { "edit-payroll": levels, "salary-revision": levels };
  await start(page, data);
  const dialog = page.getByRole("dialog");
  await page.goto("/people?search=Aarav");
  await page.getByRole("button", { name: "Edit Aarav Sharma", exact: true }).click();
  await dialog.getByRole("spinbutton", { name: "Basic salary", exact: true }).fill("91000");
  await dialog.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByText("Details saved. The salary change was sent for approval.", { exact: true })).toBeVisible();
  expect((await saved(page)).employees[0].salary).toBe(data.employees[0].salary);
  await page.goto("/people?search=Priya");
  await page.getByRole("button", { name: "Archive Priya Mehta", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText(/is needed to approve/)).toBeVisible();
  await page.goto("/approvals");
  await actAs(page, /^Priya Mehta/);
  await page.getByRole("button", { name: /^Open Salary Revision/ }).click();
  await expect(dialog.getByText("₹91,000", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Approve", exact: true }).click();
  await expect.poll(async () => (await saved(page)).employees[0].salary).toBe(91000);

  await page.goto("/payroll");
  await page.getByRole("button", { name: "Reopen payroll", exact: true }).click();
  await dialog.getByRole("button", { name: "Reopen payroll", exact: true }).click();
  await page.getByRole("button", { name: "Recalculate", exact: true }).click();
  await dialog.getByRole("button", { name: "Replace draft amounts", exact: true }).click();
  await page.getByRole("button", { name: "Review payroll for Aarav Sharma", exact: true }).click();
  await dialog.getByRole("spinbutton", { name: "Bonus", exact: true }).fill("1234");
  await dialog.getByRole("button", { name: "Send for approval", exact: true }).click();
  await expect(page.getByText(/1 payroll edit is waiting/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Finalize payroll", exact: true })).toBeDisabled();
  await page.goto("/approvals");
  await actAs(page, /^Priya Mehta/);
  await page.getByRole("button", { name: /^Open Edit Payroll/ }).click();
  await dialog.getByRole("button", { name: "Reject", exact: true }).click();
  await page.goto("/payroll");
  await expect(page.getByRole("button", { name: "Finalize payroll", exact: true })).toBeEnabled();
});

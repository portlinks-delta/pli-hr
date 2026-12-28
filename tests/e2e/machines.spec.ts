import { test, expect, type Page } from "@playwright/test";
import { lastMonth, samplePunches, seedData, workingDates } from "../../lib/hr";

type Data = ReturnType<typeof seedData>;
const saved = (page: Page): Promise<Data> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("pli-hr-demo-v3")!));
const mode = (page: Page, name: "Punch machine" | "Manual") =>
  page.getByRole("tablist", { name: "Attendance mode" }).getByRole("tab", { name, exact: true });

test("the punch machine is the default, and a correction made in Manual survives a sync", async ({ page }) => {
  const seed = seedData();
  // A past day on which this person punches in and out.
  const person = seed.employees.find((e) => e.location === "Bengaluru")!;
  const day = workingDates(seed, lastMonth()).find((d) => {
    const punches = samplePunches(seed, person, d);
    return punches.length === 4 && punches[0].machineId === "machine-blr-1";
  })!;
  const row = page.getByRole("row").filter({ hasText: person.name });
  const record = async () =>
    (await saved(page)).attendance.find((a) => a.employeeId === person.id && a.date === day);

  await page.goto(`/attendance?date=${day}`);
  await expect(mode(page, "Punch machine")).toHaveAttribute("aria-selected", "true");
  for (const name of ["Add record", "Import", "Bulk mark attendance", "Check in", `Edit attendance for ${person.name}`, `Mark ${person.name} Absent`, `Clear attendance for ${person.name}`])
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);

  await mode(page, "Manual").click();
  await expect(page.getByRole("button", { name: "Sync now" })).toHaveCount(0);
  await page.reload();
  await expect(mode(page, "Manual")).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: `Clear attendance for ${person.name}`, exact: true }).click();
  await page.getByRole("button", { name: "Clear record", exact: true }).click();
  await expect(row.getByText("Unmarked", { exact: true })).toBeVisible();
  await expect(page.getByText(/^1 Unmarked$/)).toBeVisible();
  await expect(page.getByText(/^1 of \d+ entries missing for .* payroll$/)).toBeVisible();

  await mode(page, "Punch machine").click();
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByText(/1 added · 0 updated/)).toBeVisible();
  await expect(row.getByText("Punch machine", { exact: true })).toBeVisible();
  await row.getByText("4 punches", { exact: true }).click();
  await expect(row.getByText(/[AP]M, .*[AP]M/)).toBeVisible();
  expect((await record())!.source).toBe("machine");
  await page.screenshot({ path: "artifacts/machine-daily.png", animations: "disabled" });

  await mode(page, "Manual").click();
  // A quick mark on a machine record asks for a reason instead of saving.
  await page.getByRole("button", { name: `Mark ${person.name} Absent`, exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("combobox", { name: "Attendance status" })).toContainText("Absent");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
  expect((await record())!.status).toBe("Present");
  await page.getByRole("button", { name: `Edit attendance for ${person.name}`, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/^Punches:/)).toBeVisible();
  await dialog.getByLabel("Check-out time", { exact: true }).fill("20:30");
  await dialog.getByRole("button", { name: "Save attendance", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Add a reason");
  await page.screenshot({ path: "artifacts/machine-correction.png", animations: "disabled" });
  await dialog.getByRole("textbox", { name: "Attendance note", exact: true }).fill("Machine missed the last punch");
  await dialog.getByRole("button", { name: "Save attendance", exact: true }).click();
  await expect(row.getByText("Marked by hand", { exact: true })).toBeVisible();

  await mode(page, "Punch machine").click();
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByText(/0 added · 0 updated/)).toBeVisible();
  expect(await record()).toMatchObject({ checkOut: "20:30", note: "Machine missed the last punch" });
});

test("machines are listed, and employees check in only in Manual", async ({ page }) => {
  await page.goto("/attendance");
  await page.getByRole("tab", { name: "Machines", exact: true }).click();
  await expect(page).toHaveURL(/tab=machines/);
  await expect(page.getByRole("row").filter({ hasText: "Main entrance" }).getByText("Connected", { exact: true })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Back gate" }).getByText("Offline", { exact: true })).toBeVisible();

  await page.goto("/my-attendance");
  const card = page.getByRole("region", { name: "Mark attendance" });
  await expect(card.getByText("Attendance is recorded by the punch machine.")).toBeVisible();
  await expect(card.getByRole("button")).toHaveCount(0);

  await page.goto("/attendance");
  await mode(page, "Manual").click();
  await page.goto("/my-attendance");
  await expect(card.getByRole("button")).toHaveCount(1);

  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/attendance", "/attendance?tab=machines", "/my-attendance"]) {
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

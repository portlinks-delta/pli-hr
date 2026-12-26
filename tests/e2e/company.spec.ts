import { test, expect } from "@playwright/test";
import { choose } from "./helpers";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("company address, logo, tax numbers, and registrations are checked and saved", async ({ page }) => {
  await page.goto("/company");
  const box = (name: string) => page.getByRole("textbox", { name, exact: true });
  const save = page.getByRole("button", { name: "Save settings", exact: true });
  await box("Address line 1").fill("12 MG Road");
  await box("City").fill("Bengaluru");
  await choose(page.getByRole("combobox", { name: "State", exact: true }), "Karnataka");
  await box("PIN code").fill("560001");
  await box("PAN").fill("abcde12");
  await box("TAN").fill("abcd12345e");
  await box("GSTIN").fill("29abcde1234f1z5");
  await page.getByRole("checkbox", { name: "Provident Fund (PF)", exact: true }).check();
  await page.getByLabel("Company logo file", { exact: true }).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("img", { name: "Company logo", exact: true })).toBeVisible();

  await save.click();
  await expect(page.getByText("PAN should look like ABCDE1234F.", { exact: true })).toBeVisible();
  await expect(page.getByText("Enter the PF establishment code, or untick this.", { exact: true })).toBeVisible();
  await expect(box("PAN")).toBeFocused();
  const profile = () => page.evaluate(() => JSON.parse(localStorage.getItem("pli-hr-demo-v3")!).settings.profile);
  expect(await profile()).toBeUndefined();

  await box("PAN").fill("abcde1234f");
  await box("PF establishment code").fill("KD/MAL/0012345/000");
  await save.click();
  await expect(page.getByText("Company settings saved.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(box("PAN")).toHaveValue("ABCDE1234F");
  await expect(box("GSTIN")).toHaveValue("29ABCDE1234F1Z5");
  await expect(box("PF establishment code")).toHaveValue("KDMAL0012345000");
  await expect(page.getByRole("combobox", { name: "State", exact: true })).toContainText("Karnataka");
  await expect(page.getByRole("img", { name: "Company logo", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Remove logo", exact: true }).click();
  await save.click();
  await expect.poll(async () => (await profile()).logo).toBe("");

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

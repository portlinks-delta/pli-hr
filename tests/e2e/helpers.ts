import { expect, type Locator, type Page } from "@playwright/test";
import { monthLabel } from "../../lib/hr";

/** Picks an entry from a shadcn dropdown by its text or position. */
export async function choose(dropdown: Locator, option: string | RegExp | number) {
  const list = dropdown.page().getByRole("listbox");
  await dropdown.click();
  await (typeof option === "number"
    ? list.getByRole("option").nth(option)
    : list.getByRole("option", { name: option, exact: true })
  ).click();
  await expect(list).toHaveCount(0);
}

/** Picks a YYYY-MM month from the month picker. */
export async function chooseMonth(page: Page, label: string, month: string) {
  await page.getByRole("button", { name: new RegExp(`^${label}: `) }).click();
  const target = page.getByRole("button", { name: monthLabel(month), exact: true });
  const year = page.locator('[data-slot="popover-content"] strong');
  for (let shown = Number(await year.textContent()); shown !== Number(month.slice(0, 4)); shown = Number(await year.textContent()))
    await page.getByRole("button", { name: shown > Number(month.slice(0, 4)) ? "Previous year" : "Next year", exact: true }).click();
  await target.click();
  await expect(target).toHaveCount(0);
}

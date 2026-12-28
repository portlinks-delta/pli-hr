import { test, expect } from "@playwright/test";
import { choose } from "./helpers";
import { seedData, lastMonth, workingDates } from "../../lib/hr";

test("PLI dark mode works across pages and is saved after reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "PLI dashboard", exact: true }),
  ).toBeVisible();
  const lightBackground = await page.evaluate(
    () => getComputedStyle(document.body).backgroundColor,
  );
  await page
    .getByRole("button", { name: "Switch to dark mode", exact: true })
    .click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(
    await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
  ).not.toBe(lightBackground);
  const contrast = await page.evaluate(() => {
    function luminance(color: string) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data)
        .slice(0, 3)
        .map((c) => {
          const n = c / 255;
          return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
        });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    return ["body", ".nav-link.active", ".primary-link"].map((selector) => {
      const style = getComputedStyle(document.querySelector(selector)!);
      const a = luminance(style.color),
        b = luminance(style.backgroundColor);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
  });
  expect(contrast.every((ratio) => ratio >= 4.5)).toBe(true);
  await page.screenshot({
    path: "artifacts/pli-dashboard-dark.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Switch to light mode", exact: true }),
  ).toBeVisible();
  for (const [path, title] of [
    ["/people", "People"],
    ["/payroll", "Payroll"],
    ["/payslips", "Payslips"],
    ["/calendar", "Calendar"],
    ["/reports", "Reports"],
    ["/settings", "Settings"],
    ["/company", "Company"],
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/dark/);
  }
  await page.goto("/employees");
  await page.getByRole("button", { name: "Add employee", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate((el) => getComputedStyle(el).backgroundColor),
  ).not.toBe("rgb(255, 255, 255)");
  await page.screenshot({
    path: "artifacts/pli-employee-dark.png",
    animations: "disabled",
  });
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await page
    .getByRole("button", { name: "Switch to light mode", exact: true })
    .click();
  await expect(page.locator("html")).toHaveClass(/light/);
});

test("PLI branding migration preserves existing employee changes", async ({
  page,
}) => {
  const saved = seedData();
  saved.settings.company = "Bloom Technologies";
  saved.settings.email = "people@bloom.team";
  saved.employees[0].name = "Existing Employee";
  saved.employees[0].salary = 75000;
  saved.payrolls.forEach((p) => {
    p.company = "Bloom Technologies";
  });
  await page.addInitScript(
    (data) => localStorage.setItem("bloom-hr-demo-v1", JSON.stringify(data)),
    saved,
  );
  await page.goto("/employees");
  await page
    .getByRole("textbox", { name: "Search employees…", exact: true })
    .fill("Existing Employee");
  await expect(
    page.getByText("Existing Employee", { exact: true }),
  ).toBeVisible();
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("pli-hr-demo-v3")!),
  );
  expect(stored.settings.company).toBe("PLI");
  expect(stored.employees[0].salary).toBe(75000);
});

test("all core pages load without browser errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const [path, title] of [
    ["/", "Dashboard"],
    ["/people", "People"],
    ["/attendance", "Attendance"],
    ["/leave", "Leave"],
    ["/payroll", "Payroll"],
    ["/payslips", "Payslips"],
    ["/calendar", "Calendar"],
    ["/reports", "Reports"],
    ["/settings", "Settings"],
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  expect(errors).toEqual([]);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Payroll overview", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "artifacts/pli-dashboard-desktop.png",
    fullPage: true,
    animations: "disabled",
  });
});

test("add and edit employee, persist after reload, and export Excel", async ({
  page,
}) => {
  await page.goto("/employees");
  await page.getByRole("button", { name: "Add employee", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("textbox", { name: "Full name", exact: true })
    .fill("Test Teammate");
  await dialog
    .getByRole("textbox", { name: "Work email", exact: true })
    .fill("test@pli.example");
  await choose(
    dialog.getByRole("combobox", { name: "Job title", exact: true }),
    "Product Designer",
  );
  await dialog
    .getByRole("button", { name: "Add employee", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole("textbox", { name: "Search employees…", exact: true })
    .fill("Test Teammate");
  await expect(page.getByText("Test Teammate", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Edit Test Teammate", exact: true })
    .click();
  await choose(
    dialog.getByRole("combobox", { name: "Job title", exact: true }),
    "Financial Analyst",
  );
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await page.reload();
  await page
    .getByRole("textbox", { name: "Search employees…", exact: true })
    .fill("Test Teammate");
  await expect(
    page.getByText("Financial Analyst", { exact: true }),
  ).toBeVisible();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export team", exact: true }).click();
  expect((await downloaded).suggestedFilename()).toBe("employees.xlsx");
});

test("approve leave and show it on attendance and calendar", async ({
  page,
}) => {
  await page.goto("/leave");
  await page
    .getByRole("button", { name: "Approve Arjun Nair", exact: true })
    .click();
  const row = page.getByRole("row").filter({ hasText: "Arjun Nair" });
  await expect(row.getByText("Approved", { exact: true })).toBeVisible();
  await page.goto("/calendar");
  await expect(
    page.getByRole("heading", { name: "Calendar", exact: true }),
  ).toBeVisible();
  await choose(
    page.getByRole("combobox", { name: "Calendar event filter", exact: true }),
    "Leave",
  );
  // Leave may fall in the following month near month-end; navigate to its date using the visible calendar.
  const stored = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("pli-hr-demo-v3")!).leaves.find(
        (l: { employeeId: string }) => l.employeeId === "EMP-007",
      ).start,
  );
  await page.goto(`/calendar?date=${stored}`);
  await expect(
    page.getByText("Arjun Nair · Personal leave", { exact: true }).first(),
  ).toBeVisible();
  await page.goto("/attendance");
  await page
    .getByRole("button", { name: "Attendance date", exact: true })
    .click();
  await expect(page.getByRole("grid")).toBeVisible();
  const dayLabel = await page.evaluate(
    (s) => new Date(`${s}T12:00:00`).toLocaleDateString(),
    stored,
  );
  await page.locator(`[data-day="${dayLabel}"]`).click();
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Arjun Nair" })
      .getByText("On leave", { exact: true }),
  ).toBeVisible();
});

test("create payroll, finalize it, and print-ready payslips remain locked", async ({
  page,
}) => {
  await page.goto("/payroll");
  await page.getByRole('button',{name:'Reopen payroll',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Reopen payroll',exact:true}).click();
  await page.getByRole('button',{name:'Recalculate',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Replace draft amounts',exact:true}).click();
  await page.getByRole('button',{name:'Review payroll for Aarav Sharma',exact:true}).click();
  await page.getByRole('spinbutton',{name:'Bonus',exact:true}).fill('1200');
  await page.getByRole('button',{name:'Save payroll amounts',exact:true}).click();
  await page
    .getByRole("button", { name: "Finalize payroll", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Finalize payroll", exact: true })
    .click();
  await expect(
    page.getByRole("spinbutton", { name: "Bonus", exact: true }),
  ).toHaveCount(0);
  await page.goto("/payslips");
  await page
    .getByRole("textbox", { name: "Search employees…", exact: true })
    .fill("Aarav Sharma");
  await page
    .getByRole("button", { name: "View payslip", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("dialog").getByText("₹1,200", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Print / Save PDF", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "artifacts/pli-payslip.png",
    animations: "disabled",
  });
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".printable-slip")).toHaveCSS(
    "visibility",
    "visible",
  );
  const pdf = await page.pdf({
    path: "artifacts/pli-payslip.pdf",
    format: "A4",
  });
  expect(pdf.length).toBeGreaterThan(1000);
});

test("calendar event can be created, edited, and deleted", async ({ page }) => {
  await page.goto("/calendar");
  await page.getByRole("button", { name: "Create event", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Event title", exact: true })
    .fill("Test team gathering");
  await page
    .getByRole("textbox", { name: "Event description", exact: true })
    .fill("A moment together.");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create event", exact: true })
    .click();
  await expect(
    page.getByText("Test team gathering", { exact: true }).first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Edit Test team gathering", exact: true })
    .first()
    .click();
  await page
    .getByRole("textbox", { name: "Event title", exact: true })
    .fill("Updated team gathering");
  await page.getByRole("button", { name: "Save event", exact: true }).click();
  await page
    .getByRole("button", { name: "Delete Updated team gathering", exact: true })
    .first()
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete event", exact: true })
    .click();
  await expect(
    page.getByText("Updated team gathering", { exact: true }),
  ).toHaveCount(0);
});

test("mobile navigation, layouts, and settings work", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "artifacts/pli-dashboard-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Main navigation", exact: true })
    .getByRole("link", { name: "People", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "People", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.goto("/company");
  await page
    .getByRole("textbox", { name: "Company name", exact: true })
    .fill("PLI Test Company");
  await page
    .getByRole("button", { name: "Save settings", exact: true })
    .click();
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "Company name", exact: true }),
  ).toHaveValue("PLI Test Company");
});

test("quick check-in, inline attendance pills, and 3-step payroll sync prototype work end-to-end", async ({
  page,
}) => {
  await page.goto("/attendance");
  await page.getByRole("tab", { name: "Manual", exact: true }).click();
  await expect(
    page.getByText("Mark attendance for today", { exact: true }),
  ).toBeVisible();
  await choose(
    page.getByRole("combobox", { name: "Quick punch shift", exact: true }),
    "10:00 AM – 7:00 PM",
  );
  await page.getByRole("button", { name: "Check in", exact: true }).click();
  await page.getByRole("button", { name: "Check out", exact: true }).click();
  await page.screenshot({
    path: "artifacts/pli-attendance-quick.png",
    fullPage: true,
    animations: "disabled",
  });

  const data = seedData();
  const day = workingDates(data, lastMonth()).at(-1)!;
  await page.goto("/payroll");
  await page.getByRole("button", { name: "Reopen payroll", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Reopen payroll", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Sync attendance into payroll", exact: true })
    .click();
  const initialBasic = await page
    .getByRole("row")
    .filter({ hasText: "Aarav Sharma" })
    .locator("td")
    .nth(2)
    .innerText();

  await page.goto(`/attendance?date=${day}`);
  await page
    .getByRole("button", { name: "Mark Aarav Sharma Absent", exact: true })
    .click();
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Aarav Sharma" })
      .getByText("Absent", { exact: true }),
  ).toBeVisible();

  await page.goto("/payroll");
  await expect(
    page.getByText("Attendance changed · click Sync", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Sync attendance into payroll", exact: true })
    .click();
  const updatedBasic = await page
    .getByRole("row")
    .filter({ hasText: "Aarav Sharma" })
    .locator("td")
    .nth(2)
    .innerText();
  expect(updatedBasic).not.toBe(initialBasic);
  await page.getByRole("button", { name: "Finalize & pay", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Finalize payroll", exact: true })
    .click();
  await expect(
    page.getByText("Payout finalized · Payslips ready", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "artifacts/pli-payroll-stepper.png",
    fullPage: true,
    animations: "disabled",
  });
});

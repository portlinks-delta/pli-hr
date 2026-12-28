import { test, expect, type Page } from '@playwright/test';
import * as XLSX from 'xlsx';
import { choose, chooseMonth } from './helpers';
import { readFile } from 'node:fs/promises';
import { seedData, lastMonth, monthLabel, workingDates, today, type HRData } from '../../lib/hr';

function singleEmployee() {
  const data = seedData(); data.employees = [data.employees[0]];
  // These tests mark attendance by hand.
  data.config.attendance.mode = 'manual';
  data.attendance = data.attendance.filter(a => a.employeeId === data.employees[0].id); data.leaves = [];
  data.payrolls = data.payrolls.map(p => ({ ...p, rows: p.rows.filter(r => r.employeeId === data.employees[0].id) }));
  return data;
}
async function useData(page: Page, data: HRData) { await page.addInitScript(value => { if (!localStorage.getItem('pli-hr-demo-v3')) localStorage.setItem('pli-hr-demo-v3', JSON.stringify(value)); }, data); }
async function saved(page: Page): Promise<HRData> { return page.evaluate(() => JSON.parse(localStorage.getItem('pli-hr-demo-v3')!)); }
async function createField(page: Page, name: string, area: 'employee' | 'attendance' | 'payroll', list?: string, required = false) {
  await page.goto(`/configuration?section=fields&area=${area}`);
  await page.getByRole('button', { name: 'Add field', exact: true }).click();
  await page.getByRole('textbox', { name: 'Field name', exact: true }).fill(name);
  if (list) { await choose(page.getByRole('combobox', { name: 'Field type', exact: true }), 'dropdown'); await choose(page.getByRole('combobox', { name: 'Field dropdown list', exact: true }), list); }
  if (required) await page.getByRole('checkbox', { name: 'Required when saving a record', exact: true }).check();
  await page.getByRole('button', { name: 'Save field', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
}
async function createList(page: Page, name: string, options: string[]) {
  await page.goto('/configuration?section=dropdowns');
  await page.getByRole('button', { name: 'Add dropdown list', exact: true }).click();
  await page.getByRole('textbox', { name: 'List name', exact: true }).fill(name);
  await page.getByRole('button', { name: 'Save list', exact: true }).click();
  for (const label of options) { await page.getByRole('button', { name: 'Add option', exact: true }).click(); await page.getByRole('textbox', { name: 'Option label', exact: true }).fill(label); await page.getByRole('button', { name: 'Save option', exact: true }).click(); await expect(page.getByRole('dialog')).not.toBeVisible(); }
}
async function draft(page: Page) {
  await page.goto('/payroll'); await page.getByRole('button', { name: 'Reopen payroll', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reopen payroll', exact: true }).click();
  await recalculate(page);
}
async function recalculate(page: Page) { await page.getByRole('button', { name: 'Recalculate', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Replace draft amounts', exact: true }).click(); await expect(page.getByRole('dialog')).not.toBeVisible(); }

test('settings holds configuration and old links remain compatible', async ({ page }) => {
  await page.goto('/configuration'); await expect(page).toHaveURL(/\/settings$/);
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link', { name: 'Configuration', exact: true })).toHaveCount(0);
  await expect(page.locator('.sidebar-bottom').getByRole('link', { name: 'Settings', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Pay Employees', exact: true }).click();
  await expect(page.locator('#payroll-submenu')).toHaveCount(0);
  await page.getByRole('button', { name: 'Pay Employees', exact: true }).click();
  await expect(page.locator('#payroll-submenu')).toBeVisible();
  const sections: [string, string[]][] = [['Organization', ['Departments', 'Job titles', 'Locations']], ['Fields', ['Custom fields', 'Dropdown lists']], ['Attendance', []], ['Payroll', []], ['Data', []]];
  for (const [section, subs] of sections) {
    await page.getByRole('tab', { name: section, exact: true }).click(); await expect(page.getByRole('tab', { name: section, exact: true })).toHaveAttribute('aria-selected', 'true');
    for (const sub of subs) { await page.getByRole('tab', { name: sub, exact: true }).click(); await expect(page.getByRole('tab', { name: sub, exact: true })).toHaveAttribute('aria-selected', 'true'); }
  }
  await page.goto('/settings'); await expect(page.getByRole('tablist', { name: 'Settings sections', exact: true }).getByRole('tab')).toHaveCount(6);
  await page.goto('/settings?tab=attendance'); await expect(page.getByRole('tab', { name: 'Attendance', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await page.goto('/configuration?section=fields&area=payroll'); await expect(page).toHaveURL(/\/settings\?tab=fields&sub=custom&area=payroll$/);
  await page.goto('/configuration?section=job-titles'); await expect(page).toHaveURL(/\/settings\?tab=organization&sub=job-titles$/);
  await page.goto('/settings?tab=company'); await expect(page).toHaveURL(/\/company$/); await expect(page.getByRole('heading', { name: 'Company', exact: true })).toBeVisible();
  await page.goto('/settings?tab=organization&sub=departments');
  await page.screenshot({ path: 'artifacts/pli-configuration.png', fullPage: true, animations: 'disabled' });
});

test('shared dropdowns and custom fields work across employees, attendance, payroll, and payslips', async ({ page }) => {
  test.setTimeout(120000); const data = singleEmployee(); await useData(page, data); const day = workingDates(data, lastMonth()).at(-1)!;
  await page.goto('/configuration'); await page.getByRole('button', { name: 'Add department', exact: true }).click(); await page.getByRole('textbox', { name: 'Department name', exact: true }).fill('Operations'); await page.getByRole('button', { name: 'Save department', exact: true }).click();
  await createList(page, 'Work sites', ['Main office', 'Client site']);
  await page.getByRole('button',{name:'Move Client site up',exact:true}).click(); expect((await saved(page)).dropdownLists[0].options[0].label).toBe('Client site');
  await page.getByRole('button', { name: 'Assign to form', exact: true }).click();
  await page.getByRole('textbox', { name: 'Assigned field label', exact: true }).fill('Assigned site');
  await page.getByRole('checkbox', { name: 'Required when saving a record', exact: true }).check();
  await page.getByRole('button', { name: 'Add to form', exact: true }).click();
  await expect(page.getByText('Shown in: Employee profiles (Assigned site).', { exact: true })).toBeVisible();
  await createField(page, 'Work site', 'attendance', 'Work sites', true);
  await createField(page, 'Pay reference', 'payroll', 'Work sites', true);
  await page.goto('/employees'); await page.getByRole('button', { name: 'Edit Aarav Sharma', exact: true }).click();
  await choose(page.getByRole('combobox', { name: 'Department', exact: true }), 'Operations');
  await choose(page.getByRole('combobox', { name: 'Assigned site', exact: true }), 'Main office');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.goto(`/attendance?date=${day}`); await page.getByRole('button', { name: 'Edit attendance for Aarav Sharma', exact: true }).click();
  await choose(page.getByRole('combobox', { name: 'Attendance status', exact: true }), 'Remote'); await page.getByRole('textbox', { name: 'Attendance note', exact: true }).fill('Customer meeting');
  await choose(page.getByRole('combobox', { name: 'Work site', exact: true }), 'Main office'); await page.getByRole('button', { name: 'Save attendance', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Aarav Sharma' }).getByText('Main office', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Bulk mark attendance', exact: true }).click(); await expect(page.getByRole('dialog').getByText('EXTRA DETAILS')).toHaveCount(0); await page.getByRole('checkbox', { name: 'Only fill missing attendance', exact: true }).uncheck(); await page.getByRole('button', { name: 'Apply attendance', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  const afterBulk = await saved(page); const record = afterBulk.attendance.find(a => a.employeeId === 'EMP-001' && a.date === day)!;
  expect(record.note).toBe('Customer meeting'); expect(Object.values(record.customValues!)).toHaveLength(1);
  // Work site is required on single records, but must not block bulk marking of an unmarked day.
  await page.getByRole('button', { name: 'Clear attendance for Aarav Sharma', exact: true }).click(); await page.getByRole('button', { name: 'Clear record', exact: true }).click();
  await page.getByRole('button', { name: 'Bulk mark attendance', exact: true }).click(); await page.getByRole('button', { name: 'Apply attendance', exact: true }).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  expect((await saved(page)).attendance.find(a => a.employeeId === 'EMP-001' && a.date === day)!.status).toBe('Present');
  await page.getByRole('button', { name: 'Edit attendance for Aarav Sharma', exact: true }).click(); await choose(page.getByRole('combobox', { name: 'Work site', exact: true }), 'Main office'); await page.getByRole('button', { name: 'Save attendance', exact: true }).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  await draft(page); await expect(page.getByRole('button', { name: 'Finalize payroll', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Review payroll for Aarav Sharma', exact: true }).click();
  await choose(page.getByRole('combobox', { name: 'Pay reference', exact: true }), 'Client site'); await page.getByRole('spinbutton', { name: 'Bonus', exact: true }).fill('900'); await page.getByRole('button', { name: 'Save payroll amounts', exact: true }).click();
  await recalculate(page); await page.getByRole('button', { name: 'Review payroll for Aarav Sharma', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Pay reference', exact: true })).toContainText('Client site'); await expect(page.getByRole('spinbutton', { name: 'Bonus', exact: true })).toHaveValue('0');
  await page.getByRole('button', { name: 'Save payroll amounts', exact: true }).click();
  await page.getByRole('button', { name: 'Finalize payroll', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Finalize payroll', exact: true }).click();
  await page.goto('/configuration?section=dropdowns');
  await page.getByRole('button', { name: 'Edit option Main office', exact: true }).click(); await page.getByRole('textbox', { name: 'Option label', exact: true }).fill('Head office'); await page.getByRole('button', { name: 'Save option', exact: true }).click();
  await page.getByRole('button', { name: 'Edit option Client site', exact: true }).click(); await page.getByRole('textbox', { name: 'Option label', exact: true }).fill('Project office'); await page.getByRole('button', { name: 'Save option', exact: true }).click();
  await page.getByRole('button', { name: 'Delete option Head office', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Delete entry', exact: true }).click(); await expect(page.getByText('This option has saved selections. Reassign those records or deactivate the option instead.', { exact: true })).toBeVisible(); await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Deactivate option Head office', exact: true }).click();
  await page.goto('/employees'); await page.getByRole('button', { name: 'Edit Aarav Sharma', exact: true }).click(); await expect(page.getByRole('combobox', { name: 'Assigned site', exact: true })).toContainText('Head office (inactive)'); await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await page.goto('/payslips'); await choose(page.getByRole('combobox', { name: 'Payslip month', exact: true }), monthLabel(lastMonth())); await page.getByRole('button', { name: 'View payslip', exact: true }).click(); await expect(page.getByRole('dialog').getByText('Client site', { exact: true })).toBeVisible(); await page.getByRole('dialog').locator('.no-print').getByRole('button', { name: 'Close', exact: true }).click();
  await page.goto(`/attendance?date=${day}`); await expect(page.getByRole('row').filter({ hasText: 'Aarav Sharma' }).getByText('Head office', { exact: true })).toBeVisible();
  const downloadEvent = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export day', exact: true }).click(); const file = await (await downloadEvent).path(); expect(JSON.stringify(XLSX.utils.sheet_to_json(XLSX.read(await readFile(file!)).Sheets.Sheet1))).toContain('Head office');
  await page.goto('/configuration?section=fields&area=payroll'); await page.getByRole('button', { name: 'Delete field Pay reference', exact: true }).click(); await page.getByRole('button', { name: 'Delete field', exact: true }).click();
  await page.goto('/payslips'); await choose(page.getByRole('combobox', { name: 'Payslip month', exact: true }), monthLabel(lastMonth())); await page.getByRole('button', { name: 'View payslip', exact: true }).click(); await expect(page.getByRole('dialog').getByText('Client site', { exact: true })).toBeVisible();  await draft(page); await expect(page.getByRole('button',{name:'Finalize payroll',exact:true})).toBeEnabled();
});

test('attendance create, update, clear, and bulk fill control payroll readiness', async ({ page }) => {
  const data = singleEmployee(); await useData(page, data); const day = workingDates(data, lastMonth()).at(-1)!;
  await page.goto(`/attendance?date=${day}`); await page.getByRole('button', { name: 'Clear attendance for Aarav Sharma', exact: true }).click(); await page.getByRole('button', { name: 'Clear record', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Aarav Sharma' }).getByText('Unmarked', { exact: true })).toBeVisible();
  await draft(page); await expect(page.getByRole('button', { name: 'Finalize payroll', exact: true })).toBeDisabled(); await expect(page.getByText('1 attendance entries are missing. Complete them in Attendance, then recalculate.', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open attendance', exact: true })).toHaveAttribute('href', `/attendance?date=${day}`);
  await page.getByRole('button', { name: 'View missing attendance by employee', exact: true }).click(); await page.getByRole('link', { name: /Aarav Sharma.*1 missing days/ }).click();
  await expect(page).toHaveURL(new RegExp(`date=${day}`)); await expect(page.getByRole('row').filter({ hasText: 'Aarav Sharma' }).getByText('Unmarked', { exact: true })).toBeVisible();
  await page.goto(`/attendance?date=${day}`); await page.getByRole('button', { name: 'Edit attendance for Aarav Sharma', exact: true }).click(); await choose(page.getByRole('combobox', { name: 'Attendance status', exact: true }), 'Absent'); await page.getByRole('button', { name: 'Save attendance', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Aarav Sharma' }).getByText('Absent', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear attendance for Aarav Sharma', exact: true }).click(); await page.getByRole('button', { name: 'Clear record', exact: true }).click();
  await page.getByRole('button', { name: 'Bulk mark attendance', exact: true }).click(); await page.getByRole('button', { name: 'Apply attendance', exact: true }).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.goto('/payroll'); await recalculate(page); await expect(page.getByRole('button', { name: 'Finalize payroll', exact: true })).toBeEnabled();
  await page.getByRole('textbox', { name: 'Search payroll employees…', exact: true }).fill('Aarav');
  await chooseMonth(page, 'Payroll month', today().slice(0, 7));
  await page.locator('.payroll-month-bar').getByRole('button', { name: 'Create payroll draft', exact: true }).click();
  await page.getByRole('button', { name: 'Delete draft payroll', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete draft', exact: true }).click();
  expect((await saved(page)).payrolls.some(p => p.month === today().slice(0, 7))).toBe(false);
});

test('backup restore is validated and failed saves do not overwrite records', async ({ page }) => {
  await useData(page, singleEmployee()); await page.goto('/settings?tab=data');
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download backup', exact: true }).click(); const file = await (await event).path(); const backup = await readFile(file!, 'utf8');
  expect(JSON.parse(backup).version).toBe(3);
  await page.goto('/company'); await page.getByRole('textbox', { name: 'Company name', exact: true }).fill('Temporary Company'); await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await page.goto('/settings?tab=data'); await page.getByLabel('Backup file', { exact: true }).setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(backup) }); await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await page.goto('/company'); await expect(page.getByRole('textbox', { name: 'Company name', exact: true })).toHaveValue('PLI');
  await page.goto('/settings?tab=data'); await page.getByLabel('Backup file', { exact: true }).setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{"version":999}') }); await expect(page.getByText('Unsupported data version.', { exact: true })).toBeVisible(); expect((await saved(page)).settings.company).toBe('PLI');
});

test('new salary items and overtime feed the draft and can be deactivated safely', async ({ page }) => {
  await useData(page, singleEmployee()); await page.goto('/configuration?section=payroll');
  await page.getByRole('checkbox', { name: 'Enable overtime pay', exact: true }).check(); await page.getByRole('spinbutton', { name: 'Overtime rate per hour', exact: true }).fill('150'); await page.getByRole('button', { name: 'Save payroll settings', exact: true }).click();
  await page.getByRole('button', { name: 'Add salary item', exact: true }).click(); await page.getByRole('textbox', { name: 'Item name', exact: true }).fill('Travel allowance'); await page.getByRole('spinbutton', { name: 'Default item value', exact: true }).fill('1000'); await page.getByRole('button', { name: 'Save salary item', exact: true }).click();
  await page.goto('/employees'); await page.getByRole('button', { name: 'Edit Aarav Sharma', exact: true }).click(); await page.getByRole('checkbox', { name: 'Travel allowance', exact: true }).check(); await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await draft(page); await page.getByRole('button', { name: 'Review payroll for Aarav Sharma', exact: true }).click(); await expect(page.getByRole('spinbutton', { name: 'Travel allowance amount', exact: true })).toBeVisible(); await page.getByRole('spinbutton', { name: 'Overtime hours', exact: true }).fill('2'); await page.getByRole('button', { name: 'Save payroll amounts', exact: true }).click();
  expect((await saved(page)).payrolls.find(p => p.month === lastMonth())!.rows[0].overtimePay).toBe(300);
  await page.goto('/configuration?section=payroll'); await page.getByRole('button', { name: 'Delete Travel allowance', exact: true }).click(); await page.getByRole('button', { name: 'Delete item', exact: true }).click(); await expect(page.getByText('This item is assigned to employees. Deactivate it instead, or remove the assignments in employee forms.', { exact: true })).toBeVisible(); await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click(); await page.getByRole('button', { name: 'Deactivate Travel allowance', exact: true }).click();
  await page.goto('/payroll'); await recalculate(page); expect((await saved(page)).payrolls.find(p => p.month === lastMonth())!.rows[0].items!.some(i => i.name === 'Travel allowance')).toBe(false);
});

test('leave can be edited, reviewed, cancelled, and deleted', async ({ page }) => {
  await useData(page, singleEmployee()); await page.goto('/leave'); await page.getByRole('button', { name: 'Request leave', exact: true }).click(); await page.getByRole('textbox', { name: 'Reason', exact: true }).fill('Personal appointment'); await page.getByRole('button', { name: 'Submit request', exact: true }).click();
  await page.getByRole('button', { name: 'Approve Aarav Sharma', exact: true }).click(); await page.getByRole('button', { name: 'Edit leave for Aarav Sharma', exact: true }).click(); await page.getByRole('button', { name: 'Continue editing', exact: true }).click(); await page.getByRole('textbox', { name: 'Reason', exact: true }).fill('Updated appointment'); await page.getByRole('button', { name: 'Save leave request', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: 'Aarav Sharma' }); await expect(row.getByText('Pending', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reject Aarav Sharma', exact: true }).click(); await page.getByRole('button', { name: 'Reject request', exact: true }).click(); await expect(row.getByText('Rejected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit leave for Aarav Sharma', exact: true }).click(); await page.getByRole('button', { name: 'Save leave request', exact: true }).click(); await page.getByRole('button', { name: 'Approve Aarav Sharma', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel leave for Aarav Sharma', exact: true }).click(); await page.getByRole('button', { name: 'Cancel leave', exact: true }).click(); await expect(row.getByText('Cancelled', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Delete leave for Aarav Sharma', exact: true }).click(); await page.getByRole('button', { name: 'Delete request', exact: true }).click(); await expect(page.getByRole('row').filter({ hasText: 'Aarav Sharma' })).toHaveCount(0);
});

test('storage quota errors do not commit company changes', async ({ page }) => {
  await page.addInitScript(() => { const original = Storage.prototype.setItem; let writes = 0; Storage.prototype.setItem = function(key, value) { if (key === 'pli-hr-demo-v3' && ++writes > 1) throw new DOMException('Full', 'QuotaExceededError'); return original.call(this, key, value); }; });
  await page.goto('/company'); await page.getByRole('textbox', { name: 'Company name', exact: true }).fill('Unsaved Company'); await page.getByRole('button', { name: 'Save settings', exact: true }).click(); await expect(page.getByText('Could not save changes. Browser storage is full or unavailable.', { exact: true })).toBeVisible(); expect((await saved(page)).settings.company).toBe('PLI');
});

test('configuration remains usable on mobile in dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/configuration'); await page.getByRole('button', { name: 'Switch to dark mode', exact: true }).click();
  for (const section of ['Departments', 'Locations', 'Fields', 'Dropdown lists', 'Custom fields', 'Attendance', 'Payroll', 'Organization']) { await page.getByRole('tab', { name: section, exact: true }).click(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
  await page.getByRole('tab', { name: 'Departments', exact: true }).click(); await page.screenshot({ path: 'artifacts/pli-configuration-mobile-dark.png', fullPage: true, animations: 'disabled' });
});

test('attendance shift timings are preconfigured, updatable in config, and drive punch-in with 1h break', async ({ page }) => {
  const data = singleEmployee();
  data.config.attendance.workdays = [1, 2, 3, 4, 5];
  delete data.config.attendance.sixDayWeekApplied;
  data.attendance = data.attendance.filter(a => new Date(`${a.date}T12:00:00`).getDay() !== 6);
  await useData(page, data); const day = workingDates(singleEmployee(), lastMonth()).at(-1)!;
  await page.goto('/configuration?section=attendance');
  await expect(page.getByRole('textbox', { name: 'Shift 1 label', exact: true })).toHaveValue('8:00 AM – 5:00 PM');
  await expect(page.getByRole('textbox', { name: 'Shift 2 label', exact: true })).toHaveValue('9:00 AM – 6:00 PM');
  await expect(page.getByRole('textbox', { name: 'Shift 3 label', exact: true })).toHaveValue('10:00 AM – 7:00 PM');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Saturday', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Add shift timing', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Shift 4 label', exact: true })).toHaveValue('11:00 AM – 8:00 PM');
  await page.getByRole('button', { name: 'Save shift timings', exact: true }).click();
  await page.goto(`/attendance?date=${day}`);
  await choose(page.getByRole('combobox', { name: 'Filter shift timing', exact: true }), '11:00 AM – 8:00 PM');
  await choose(page.getByRole('combobox', { name: 'Filter shift timing', exact: true }), 'All timings');
  await page.goto('/configuration?section=attendance');
  await page.getByRole('button', { name: 'Delete shift 11:00 AM – 8:00 PM', exact: true }).click();
  await page.getByRole('button', { name: 'Save shift timings', exact: true }).click();
  await page.getByLabel('Shift 1 start time', { exact: true }).fill('08:30');
  await page.getByRole('button', { name: 'Save shift timings', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Shift 1 label', exact: true })).toHaveValue('8:30 AM – 5:00 PM');
  await page.getByRole('button', { name: 'Reset to PLI defaults', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Shift 1 label', exact: true })).toHaveValue('8:00 AM – 5:00 PM');
  await page.goto(`/attendance?date=${day}`);
  await page.getByRole('button', { name: 'Edit attendance for Aarav Sharma', exact: true }).click();
  await choose(page.getByRole('combobox', { name: 'Shift timing', exact: true }), '10:00 AM – 7:00 PM');
  await expect(page.getByLabel('Punch-in time', { exact: true })).toHaveValue('10:00');
  await expect(page.getByLabel('Check-out time', { exact: true })).toHaveValue('19:00');
  await expect(page.getByLabel('Check-out time', { exact: true })).toBeEditable();
  await expect(page.getByText('1h break · 8h net work', { exact: true })).toBeVisible();
  await page.getByLabel('Punch-in time', { exact: true }).fill('10:15');
  await expect(page.getByText('1h break · 7h 45m net work', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save attendance', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: 'Aarav Sharma' });
  await expect(row.getByText('10:00 AM – 7:00 PM', { exact: true })).toBeVisible();
  await expect(row.getByText('Late (15m)', { exact: true })).toBeVisible();
  // Saturdays are working days after the update, and only the daily view exists.
  const firstSaturday = workingDates(singleEmployee(), lastMonth()).find(d => new Date(`${d}T12:00:00`).getDay() === 6)!;
  await page.goto(`/attendance?date=${firstSaturday}`);
  await expect(page.getByRole('button', { name: 'Mark Aarav Sharma Present', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Monthly', exact: true })).toHaveCount(0);
});

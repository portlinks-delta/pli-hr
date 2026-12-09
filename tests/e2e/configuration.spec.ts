import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { seedData, lastMonth, workingDates, today, type HRData } from '../../lib/hr';

function singleEmployee() {
  const data = seedData(); data.employees = [data.employees[0]];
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
  if (list) { await page.getByRole('combobox', { name: 'Field type', exact: true }).selectOption('dropdown'); await page.getByRole('combobox', { name: 'Field dropdown list', exact: true }).selectOption({ label: list }); }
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

test('configuration is separate and old settings links remain compatible', async ({ page }) => {
  await page.goto('/configuration');
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Configuration', exact: true })).toBeVisible();
  for (const section of ['Departments', 'Job titles', 'Locations', 'Dropdown lists', 'Custom fields', 'Attendance', 'Payroll']) { await page.getByRole('tab', { name: section, exact: true }).click(); await expect(page.getByRole('tab', { name: section, exact: true })).toHaveAttribute('aria-selected', 'true'); }
  await page.goto('/settings'); await expect(page.getByRole('tab')).toHaveCount(2);
  await page.goto('/settings?tab=attendance'); await expect(page).toHaveURL(/configuration\?section=attendance/);
  await expect(page.getByRole('heading', { name: 'Configuration', exact: true })).toBeVisible();
  await page.goto('/configuration?section=departments');
  await page.screenshot({ path: 'artifacts/pli-configuration.png', fullPage: true, animations: 'disabled' });
});

test('shared dropdowns and custom fields work across employees, attendance, payroll, and payslips', async ({ page }) => {
  test.setTimeout(120000); const data = singleEmployee(); await useData(page, data); const day = workingDates(data, lastMonth()).at(-1)!;
  await page.goto('/configuration'); await page.getByRole('button', { name: 'Add department', exact: true }).click(); await page.getByRole('textbox', { name: 'Department name', exact: true }).fill('Operations'); await page.getByRole('button', { name: 'Save department', exact: true }).click();
  await createList(page, 'Work sites', ['Main office', 'Client site']);
  await page.getByRole('button',{name:'Move Client site up',exact:true}).click(); expect((await saved(page)).dropdownLists[0].options[0].label).toBe('Client site');
  await createField(page, 'Assigned site', 'employee', 'Work sites', true);
  await createField(page, 'Work site', 'attendance', 'Work sites', true);
  await createField(page, 'Pay reference', 'payroll', 'Work sites', true);
  await page.goto('/employees'); await page.getByRole('button', { name: 'Edit Aarav Sharma', exact: true }).click();
  await page.getByRole('combobox', { name: 'Department', exact: true }).selectOption({ label: 'Operations' });
  await page.getByRole('combobox', { name: 'Assigned site', exact: true }).selectOption({ label: 'Main office' });
  await page.getByRole('button', { name: 'Save changes', exact: true }).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.goto(`/attendance?date=${day}`); await page.getByRole('button', { name: 'Edit attendance for Aarav Sharma', exact: true }).click();
  await page.getByRole('combobox', { name: 'Attendance status', exact: true }).selectOption('Remote'); await page.getByRole('textbox', { name: 'Attendance note', exact: true }).fill('Customer meeting');
  await page.getByRole('combobox', { name: 'Work site', exact: true }).selectOption({ label: 'Main office' }); await page.getByRole('button', { name: 'Save attendance', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Aarav Sharma' }).getByText('Main office', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Bulk mark attendance', exact: true }).click(); await page.getByRole('checkbox', { name: 'Only fill missing attendance', exact: true }).uncheck(); await page.getByRole('button', { name: 'Apply attendance', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  const afterBulk = await saved(page); const record = afterBulk.attendance.find(a => a.employeeId === 'EMP-001' && a.date === day)!;
  expect(record.note).toBe('Customer meeting'); expect(Object.values(record.customValues!)).toHaveLength(1);
  await draft(page); await expect(page.getByRole('button', { name: 'Finalize payroll', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Review payroll for Aarav Sharma', exact: true }).click();
  await page.getByRole('combobox', { name: 'Pay reference', exact: true }).selectOption({ label: 'Client site' }); await page.getByRole('spinbutton', { name: 'Bonus', exact: true }).fill('900'); await page.getByRole('button', { name: 'Save payroll amounts', exact: true }).click();
  await recalculate(page); await page.getByRole('button', { name: 'Review payroll for Aarav Sharma', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Pay reference', exact: true }).locator('option:checked')).toHaveText('Client site'); await expect(page.getByRole('spinbutton', { name: 'Bonus', exact: true })).toHaveValue('0');
  await page.getByRole('button', { name: 'Save payroll amounts', exact: true }).click();
  await page.getByRole('button', { name: 'Finalize payroll', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Finalize payroll', exact: true }).click();
  await page.goto('/configuration?section=dropdowns');
  await page.getByRole('button', { name: 'Edit option Main office', exact: true }).click(); await page.getByRole('textbox', { name: 'Option label', exact: true }).fill('Head office'); await page.getByRole('button', { name: 'Save option', exact: true }).click();
  await page.getByRole('button', { name: 'Edit option Client site', exact: true }).click(); await page.getByRole('textbox', { name: 'Option label', exact: true }).fill('Project office'); await page.getByRole('button', { name: 'Save option', exact: true }).click();
  await page.getByRole('button', { name: 'Delete option Head office', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Delete entry', exact: true }).click(); await expect(page.getByText('This option has saved selections. Reassign those records or deactivate the option instead.', { exact: true })).toBeVisible(); await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Deactivate option Head office', exact: true }).click();
  await page.goto('/employees'); await page.getByRole('button', { name: 'Edit Aarav Sharma', exact: true }).click(); await expect(page.getByRole('combobox', { name: 'Assigned site', exact: true }).locator('option:checked')).toHaveText('Head office (inactive)'); await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await page.goto('/payslips'); await page.getByRole('combobox', { name: 'Payslip month', exact: true }).selectOption(lastMonth()); await page.getByRole('button', { name: 'View payslip', exact: true }).click(); await expect(page.getByRole('dialog').getByText('Client site', { exact: true })).toBeVisible(); await page.getByRole('dialog').locator('.no-print').getByRole('button', { name: 'Close', exact: true }).click();
  await page.goto(`/attendance?date=${day}`); await expect(page.getByRole('row').filter({ hasText: 'Aarav Sharma' }).getByText('Head office', { exact: true })).toBeVisible();
  const downloadEvent = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export day', exact: true }).click(); const file = await (await downloadEvent).path(); expect(await readFile(file!, 'utf8')).toContain('Head office');
  await page.goto('/configuration?section=fields&area=payroll'); await page.getByRole('button', { name: 'Delete field Pay reference', exact: true }).click(); await page.getByRole('button', { name: 'Delete field', exact: true }).click();
  await page.goto('/payslips'); await page.getByRole('combobox', { name: 'Payslip month', exact: true }).selectOption(lastMonth()); await page.getByRole('button', { name: 'View payslip', exact: true }).click(); await expect(page.getByRole('dialog').getByText('Client site', { exact: true })).toBeVisible();  await draft(page); await expect(page.getByRole('button',{name:'Finalize payroll',exact:true})).toBeEnabled();
});

test('attendance create, update, clear, and bulk fill control payroll readiness', async ({ page }) => {
  const data = singleEmployee(); await useData(page, data); const day = workingDates(data, lastMonth()).at(-1)!;
  await page.goto(`/attendance?date=${day}`); await page.getByRole('button', { name: 'Clear attendance for Aarav Sharma', exact: true }).click(); await page.getByRole('button', { name: 'Clear record', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Aarav Sharma' }).getByText('Unmarked', { exact: true })).toBeVisible();
  await draft(page); await expect(page.getByRole('button', { name: 'Finalize payroll', exact: true })).toBeDisabled(); await expect(page.getByText('1 attendance entries are missing. Complete them in Attendance, then recalculate.', { exact: true })).toBeVisible();
  await page.goto(`/attendance?date=${day}`); await page.getByRole('button', { name: 'Edit attendance for Aarav Sharma', exact: true }).click(); await page.getByRole('combobox', { name: 'Attendance status', exact: true }).selectOption('Absent'); await page.getByRole('button', { name: 'Save attendance', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Aarav Sharma' }).getByText('Absent', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear attendance for Aarav Sharma', exact: true }).click(); await page.getByRole('button', { name: 'Clear record', exact: true }).click();
  await page.getByRole('button', { name: 'Bulk mark attendance', exact: true }).click(); await page.getByRole('button', { name: 'Apply attendance', exact: true }).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.goto('/payroll'); await recalculate(page); await expect(page.getByRole('button', { name: 'Finalize payroll', exact: true })).toBeEnabled();
  await page.getByRole('textbox', { name: 'Search payroll employees…', exact: true }).fill('Aarav');
  await page.getByLabel('Payroll month', { exact: true }).fill(today().slice(0, 7));
  await page.locator('.payroll-month-bar').getByRole('button', { name: 'Create payroll draft', exact: true }).click();
  await page.getByRole('button', { name: 'Delete draft payroll', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete draft', exact: true }).click();
  expect((await saved(page)).payrolls.some(p => p.month === today().slice(0, 7))).toBe(false);
});

test('backup restore is validated and failed saves do not overwrite records', async ({ page }) => {
  await useData(page, singleEmployee()); await page.goto('/settings?tab=data');
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download backup', exact: true }).click(); const file = await (await event).path(); const backup = await readFile(file!, 'utf8');
  expect(JSON.parse(backup).version).toBe(3);
  await page.goto('/settings'); await page.getByRole('textbox', { name: 'Company name', exact: true }).fill('Temporary Company'); await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await page.goto('/settings?tab=data'); await page.getByLabel('Backup file', { exact: true }).setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(backup) }); await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await page.goto('/settings'); await expect(page.getByRole('textbox', { name: 'Company name', exact: true })).toHaveValue('PLI');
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
  await page.goto('/settings'); await page.getByRole('textbox', { name: 'Company name', exact: true }).fill('Unsaved Company'); await page.getByRole('button', { name: 'Save settings', exact: true }).click(); await expect(page.getByText('Could not save changes. Browser storage is full or unavailable.', { exact: true })).toBeVisible(); expect((await saved(page)).settings.company).toBe('PLI');
});

test('configuration remains usable on mobile in dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/configuration'); await page.getByRole('button', { name: 'Switch to dark mode', exact: true }).click();
  for (const section of ['Departments', 'Dropdown lists', 'Custom fields', 'Attendance', 'Payroll']) { await page.getByRole('tab', { name: section, exact: true }).click(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
  await page.getByRole('tab', { name: 'Departments', exact: true }).click(); await page.screenshot({ path: 'artifacts/pli-configuration-mobile-dark.png', fullPage: true, animations: 'disabled' });
});

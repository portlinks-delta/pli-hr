# PLI HR & Payroll

A frontend HR and payroll prototype built with Next.js, Tailwind CSS, and shadcn/ui. Includes employees, attendance, leave approvals, monthly payroll, payslips, calendar events, reports, and company settings.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:3000. The prototype uses fictional employee data, INR, monthly payroll, and India Standard Time. Changes are saved in this browser. Reset sample records from Settings.

## Brand colors and dark mode

All colors are defined in `app/globals.css`. Change `--pli-blue`, `--pli-gold`, and `--pli-blue-deep` at the top of the file to update PLI branding. The `.dark` block defines dark-mode surfaces and text contrast. Charts and components refer to these CSS variables; palette values are not hardcoded in page components.

Use the moon/sun button in the top bar to switch themes. Your preference is saved on this device.

## Payroll and leave

- Create a payroll draft for a month, edit allowances, bonuses, and deductions, then finalize it to generate payslips.
- Finalized payslips keep the salary amounts recorded in that run. Open a payslip and choose Print / Save PDF.
- Pay Employees also has Loans, Advance Salary, Reimbursements and One-time Payment. Approved entries are added to payroll from the chosen month and count as paid or recovered when it is finalized; reopening it undoes that. If the month is already finalized, they go into the next payroll.
- Employees claim a reimbursement with a bill under My Pay. Bills are stored in this browser and are not part of JSON backups.
- Deduction amounts are illustrative. This demo does not calculate statutory taxes or make payments.
- Each employee has 24 calendar days of leave per year, shared across all leave types. Pending requests reserve days; approved requests also appear in attendance and the calendar.
- Company events can be added, edited, and deleted. Employee and payroll records can be exported as Excel files. Imports accept Excel (.xlsx, .xls) and CSV.

## People, attendance, and documents

- People has tabs for active, full-time, part-time, draft, and archived employees. Drafts stay out of attendance and payroll until you add them.
- Attendance comes from the punch machines by default and is read-only. Sync now collects a day's punches: the first is the check-in and the last is the check-out. A day without punches stays unmarked. Attendance > Machines lists the sample devices; no real device is connected.
- Switch to Manual on the Attendance page to mark attendance or correct a time. The setting applies to the whole company. Entries made by hand are never changed by a sync, and changing a machine record needs a reason.
- In Manual, employees check in and out from My Attendance. Today saves the actual time; quick punches for earlier days use the shift times.
- Uploaded documents are stored in this browser (IndexedDB). JSON backups include their details but not the files.

## Salary from CTC

Save a CTC structure under Settings > Payroll, then use Fill from CTC in the employee form. Percentages must total 100%. Fixed amounts and rounding are balanced in Special Allowance. CTC here means yearly earnings. The Taxable setting is a label; no tax is calculated.

## Approvals

Set up approvers under Settings > Approvals for payroll edits, payroll finalizing, and salary revisions. Each can have several levels. Without a workflow, changes apply right away. People act through the "Preview as" picker, so this shows the process but does not control access.

## Checks

```sh
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Unit tests use Node.js 24's built-in TypeScript support. Browser tests use Playwright with installed Google Chrome and reuse the development server on port 3000 when available. Screenshots and sample print output are written to the ignored `artifacts/` directory.

There is no backend, sign-in service, or database connection. This is a local prototype with sample data.

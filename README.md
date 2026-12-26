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
- Deduction amounts are illustrative. This demo does not calculate statutory taxes or make payments.
- Each employee has 24 calendar days of leave per year, shared across all leave types. Pending requests reserve days; approved requests also appear in attendance and the calendar.
- Company events can be added, edited, and deleted. Employee and payroll records can be exported as Excel files. Imports accept Excel (.xlsx, .xls) and CSV.

## Checks

```sh
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Unit tests use Node.js 24's built-in TypeScript support. Browser tests use Playwright with installed Google Chrome and reuse the development server on port 3000 when available. Screenshots and sample print output are written to the ignored `artifacts/` directory.

There is no backend, sign-in service, or database connection. This is a local prototype with sample data.

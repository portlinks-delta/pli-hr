import { notFound } from "next/navigation";
import { Employees } from "@/components/hr/employees";
import { AttendanceHub } from "@/components/hr/attendance-hub";
import { PayrollPage, PayslipsPage } from "@/components/hr/payroll";
import { ReportsPage } from "@/components/hr/reports";
import { SettingsPage } from "@/components/hr/settings";
import { DocumentsPage } from "@/components/hr/documents";
import { CompanyPage } from "@/components/hr/company";
import { ApprovalsPage } from "@/components/hr/approvals";
import { ExtraPayPage } from "@/components/hr/extra-pay";
import { LoansPage } from "@/components/hr/loans";
import { MyAttendancePage, MyDocumentsPage, MyPayPage } from "@/components/hr/my-space";

const sections = [
  "people",
  "documents",
  "my-pay",
  "my-attendance",
  "my-documents",
  "attendance",
  "payroll",
  "loans",
  "advance-salary",
  "reimbursements",
  "one-time-payment",
  "payslips",
  "approvals",
  "reports",
  "company",
  "settings",
];
// These pages require the browser-local demo store before showing their content.
export const instant = false;
export function generateStaticParams() {
  return sections.map((section) => ({ section }));
}
export default async function SectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  switch (section) {
    case "people":
      return <Employees />;
    case "documents":
      return <DocumentsPage />;
    case "my-pay":
      return <MyPayPage />;
    case "my-attendance":
      return <MyAttendancePage />;
    case "my-documents":
      return <MyDocumentsPage />;
    case "attendance":
      return <AttendanceHub />;
    case "payroll":
      return <PayrollPage />;
    case "loans":
      return <LoansPage />;
    case "advance-salary":
      return <ExtraPayPage key={section} kind="advance" />;
    case "reimbursements":
      return <ExtraPayPage key={section} kind="reimbursement" />;
    case "one-time-payment":
      return <ExtraPayPage key={section} kind="one-time" />;
    case "payslips":
      return <PayslipsPage />;
    case "approvals":
      return <ApprovalsPage />;
    case "reports":
      return <ReportsPage />;
    case "company":
      return <CompanyPage />;
    case "settings":
      return <SettingsPage />;
    default:
      notFound();
  }
}

import { notFound } from "next/navigation";
import { Employees } from "@/components/hr/employees";
import { AttendancePage } from "@/components/hr/attendance";
import { LeavePage } from "@/components/hr/leave";
import { PayrollPage, PayslipsPage } from "@/components/hr/payroll";
import { CalendarPage } from "@/components/hr/calendar-page";
import { ReportsPage } from "@/components/hr/reports";
import { SettingsPage } from "@/components/hr/settings";
import { ConfigurationPage } from "@/components/hr/configuration-center";

const sections = [
  "employees",
  "attendance",
  "leave",
  "payroll",
  "payslips",
  "calendar",
  "reports",
  "settings",
  "configuration",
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
    case "employees":
      return <Employees />;
    case "attendance":
      return <AttendancePage />;
    case "leave":
      return <LeavePage />;
    case "payroll":
      return <PayrollPage />;
    case "payslips":
      return <PayslipsPage />;
    case "calendar":
      return <CalendarPage />;
    case "reports":
      return <ReportsPage />;
    case "settings":
      return <SettingsPage />;
    case "configuration":
      return <ConfigurationPage />;
    default:
      notFound();
  }
}

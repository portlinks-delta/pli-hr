"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeading } from "./shared";
import { SetupLists } from "./configuration";
import { CustomFieldsPanel, DropdownListsPanel } from "./field-configuration";
import { AttendanceSettings, PayrollSettings } from "./settings";
import { type FieldScope } from "@/lib/hr";

const sections = [
  { key: "departments", label: "Departments" },
  { key: "job-titles", label: "Job titles" },
  { key: "locations", label: "Locations" },
  { key: "dropdowns", label: "Dropdown lists" },
  { key: "fields", label: "Custom fields" },
  { key: "attendance", label: "Attendance" },
  { key: "payroll", label: "Payroll" },
];
function ConfigurationContent() {
  const params = useSearchParams();
  const router = useRouter();
  const section = sections.some((s) => s.key === params.get("section"))
    ? params.get("section")!
    : "departments";
  const area = ["employee", "attendance", "payroll"].includes(
    params.get("area") ?? "",
  )
    ? (params.get("area") as FieldScope)
    : "employee";
  return (
    <>
      <PageHeading
        title="Configuration"
        description="Manage form choices, custom fields, attendance rules, and payroll items."
      />
      <div
        className="settings-tabs"
        role="tablist"
        aria-label="Configuration sections"
      >
        {sections.map((s) => (
          <button
            key={s.key}
            id={`config-${s.key}`}
            role="tab"
            aria-selected={section === s.key}
            aria-controls="configuration-panel"
            onClick={() =>
              router.push(`/configuration?section=${s.key}`, { scroll: false })
            }
          >
            {s.label}
          </button>
        ))}
      </div>
      <div
        id="configuration-panel"
        role="tabpanel"
        aria-labelledby={`config-${section}`}
        key={`${section}-${area}-${params.get("list") ?? ""}`}
      >
        {section === "departments" ? (
          <SetupLists fixedKind="departments" />
        ) : section === "job-titles" ? (
          <SetupLists fixedKind="roles" />
        ) : section === "locations" ? (
          <SetupLists fixedKind="locations" />
        ) : section === "dropdowns" ? (
          <DropdownListsPanel initialList={params.get("list") ?? undefined} />
        ) : section === "fields" ? (
          <CustomFieldsPanel area={area} />
        ) : section === "attendance" ? (
          <AttendanceSettings />
        ) : (
          <PayrollSettings />
        )}
      </div>
    </>
  );
}
export function ConfigurationPage() {
  return (
    <Suspense fallback={<p>Loading configuration…</p>}>
      <ConfigurationContent />
    </Suspense>
  );
}

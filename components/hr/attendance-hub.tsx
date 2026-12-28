"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AttendancePage } from "./attendance";
import { AttendanceRequestsPage } from "./attendance-requests";
import { CalendarPage } from "./calendar-page";
import { LeavePage } from "./leave";
import { MachinesPage } from "./machines";
import { useHR } from "./provider";
import { PageTabs, WithPageTabs } from "./shared";
import { pendingRequests } from "@/lib/hr";

const tabs = [
  { key: "daily", label: "Daily" },
  { key: "calendar", label: "Calendar" },
  { key: "leave", label: "Leave" },
  { key: "requests", label: "Requests" },
  { key: "machines", label: "Machines" },
];

function AttendanceHubContent() {
  const params = useSearchParams();
  const { data } = useHR();
  const waiting = pendingRequests(data).length;
  const requested = params.get("tab") ?? "daily";
  const tab = tabs.some((t) => t.key === requested) ? requested : "daily";
  return (
    <WithPageTabs
      tabs={
        <PageTabs
          tabs={tabs.map((t) =>
            t.key === "requests" && waiting
              ? { ...t, label: `${t.label} (${waiting})` }
              : t,
          )}
          value={tab}
          label="Attendance views"
          href={(key) => (key === "daily" ? "/attendance" : `/attendance?tab=${key}`)}
        />
      }
    >
      <div key={tab}>
        {tab === "calendar" ? (
          <CalendarPage />
        ) : tab === "leave" ? (
          <LeavePage />
        ) : tab === "requests" ? (
          <AttendanceRequestsPage />
        ) : tab === "machines" ? (
          <MachinesPage />
        ) : (
          <AttendancePage />
        )}
      </div>
    </WithPageTabs>
  );
}

export function AttendanceHub() {
  return (
    <Suspense fallback={<p>Loading attendance…</p>}>
      <AttendanceHubContent />
    </Suspense>
  );
}

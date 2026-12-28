"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Plus,
  Pencil,
  Trash2,
  Download,
  Upload,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHR } from "./provider";
import { PageHeading, PageTabs, Panel, Field, FileButton, Modal, Empty } from "./shared";
import { CheckField, LeaveTypes, SalaryItems, SetupLists } from "./configuration";
import { CustomFieldsPanel, DropdownListsPanel } from "./field-configuration";
import { WorkflowSettings } from "./approvals";
import { CtcStructure } from "./ctc-structure";
import { EventForm } from "./calendar-page";
import {
  downloadText,
  formatDuration,
  formatTime12h,
  migrateData,
  PLI_ATTENDANCE_TIMINGS,
  PLI_BREAK_MINUTES,
  prettyDate,
  timeMinutes,
  today,
  validTime,
  WORKFLOW_KINDS,
  type WorkflowKind,
  type AttendanceTiming,
  type CompanyEvent,
  type FieldScope,
  type HRData,
} from "@/lib/hr";

 export function AttendanceSettings() {
  const { data, update } = useHR();
  const [form, setForm] = useState(data.config.attendance);
  const [timings, setTimings] = useState<AttendanceTiming[]>(
    data.config.attendance.timings,
  );
  const [timingError, setTimingError] = useState("");
  const [edit, setEdit] = useState<CompanyEvent | "new" | null>(null);
  const [remove, setRemove] = useState<CompanyEvent | null>(null);
  useEffect(() => {
    setTimings(data.config.attendance.timings);
  }, [data.config.attendance.timings]);
  function save(e: FormEvent) {
    e.preventDefault();
    if (
      update((d) => ({
        ...d,
        config: {
          ...d.config,
          attendance: {
            ...d.config.attendance,
            workdays: [...form.workdays].sort(),
            annualLeaveDays: form.annualLeaveDays,
          },
        },
      }))
    )
      toast.success(
        "Attendance settings saved. Recalculate affected payroll drafts to apply the changes.",
      );
  }
  function addTiming() {
    setTimingError("");
    const start = "11:00";
    const end = "20:00";
    setTimings((prev) => [
      ...prev,
      {
        id: `shift-${crypto.randomUUID().slice(0, 8)}`,
        label: `${formatTime12h(start)} – ${formatTime12h(end)}`,
        start,
        end,
      },
    ]);
  }
  function removeTiming(id: string) {
    if (timings.length <= 1) {
      return setTimingError("Keep at least one shift timing.");
    }
    const usedCount = data.attendance.filter((a) => a.timingId === id).length;
    if (usedCount > 0) {
      return setTimingError(
        `This shift has ${usedCount} saved attendance records and cannot be deleted.`,
      );
    }
    setTimingError("");
    setTimings((prev) => prev.filter((t) => t.id !== id));
  }
  function updateTiming(
    id: string,
    patch: Partial<Pick<AttendanceTiming, "label" | "start" | "end">>,
  ) {
    setTimingError("");
    setTimings((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const next = { ...t, ...patch };
        const autoPrev = `${formatTime12h(t.start)} – ${formatTime12h(t.end)}`;
        if (
          patch.label === undefined &&
          (t.label === autoPrev || !t.label.trim()) &&
          validTime(next.start) &&
          validTime(next.end)
        ) {
          next.label = `${formatTime12h(next.start)} – ${formatTime12h(next.end)}`;
        }
        return next;
      }),
    );
  }
  function saveTimings(e: FormEvent) {
    e.preventDefault();
    const cleaned = timings.map((t) => ({ ...t, label: t.label.trim() }));
    if (
      cleaned.some(
        (t) =>
          !t.label ||
          !validTime(t.start) ||
          !validTime(t.end) ||
          timeMinutes(t.end) <= timeMinutes(t.start),
      )
    ) {
      return setTimingError(
        "Each shift needs a name and an end time after its start time.",
      );
    }
    if (
      update((d) => ({
        ...d,
        config: {
          ...d.config,
          attendance: {
            ...d.config.attendance,
            timings: cleaned,
          },
        },
      }))
    ) {
      setTimingError("");
      toast.success("Shift timings saved.");
    }
  }
  function resetTimings() {
    const defaults = structuredClone(PLI_ATTENDANCE_TIMINGS);
    setTimings(defaults);
    setTimingError("");
    if (
      update((d) => ({
        ...d,
        config: {
          ...d.config,
          attendance: {
            ...d.config.attendance,
            timings: defaults,
          },
        },
      }))
    ) {
      toast.success("Shift timings reset to PLI defaults.");
    }
  }
  return (
    <>
      <Panel
        title="Attendance settings"
        description="Set the working week and annual paid leave allowance."
      >
        <form className="settings-form form-stack" onSubmit={save}>
          <Field label="Working weekdays">
            <div className="weekday-options">
              {[
                "Sunday",
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
              ].map((day, i) => (
                <CheckField
                  key={day}
                  label={day}
                  checked={form.workdays.includes(i)}
                  onChange={(checked) =>
                    setForm({
                      ...form,
                      workdays: checked
                        ? [...form.workdays, i]
                        : form.workdays.filter((d) => d !== i),
                    })
                  }
                />
              ))}
            </div>
          </Field>
          <Field label="Annual paid leave allowance (calendar days)">
            <Input
              className="config-number"
              aria-label="Annual paid leave allowance"
              type="number"
              min="0"
              max="366"
              step="1"
              required
              value={form.annualLeaveDays}
              onChange={(e) =>
                setForm({ ...form, annualLeaveDays: Number(e.target.value) })
              }
            />
          </Field>
          <p className="muted text-sm">
            All paid leave types share this allowance. Unticked days and holidays
            do not need attendance.
          </p>
          <div className="form-actions">
            <Button type="submit">Save attendance settings</Button>
          </div>
        </form>
      </Panel>
      <Panel
        title="Shift timings"
        description="Shifts people can be assigned in Attendance. A 1-hour break is taken off each shift."
        action={
          <div className="heading-actions">
            <Button type="button" variant="outline" onClick={addTiming}>
              <Plus size={16} />
              Add shift timing
            </Button>
            <Button type="button" variant="outline" onClick={resetTimings}>
              <RotateCcw size={16} />
              Reset to PLI defaults
            </Button>
          </div>
        }
      >
        <form className="settings-form form-stack" onSubmit={saveTimings}>
          <div className="timing-config-list grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))]!">
            {timings.map((timing, index) => {
              const netMinutes =
                validTime(timing.start) && validTime(timing.end)
                  ? Math.max(
                      0,
                      timeMinutes(timing.end) -
                        timeMinutes(timing.start) -
                        PLI_BREAK_MINUTES,
                    )
                  : 0;
              return (
                <div className="timing-config-row" key={timing.id}>
                  <Field label={`Shift ${index + 1} label`}>
                    <Input
                      aria-label={`Shift ${index + 1} label`}
                      required
                      maxLength={80}
                      value={timing.label}
                      onChange={(e) =>
                        updateTiming(timing.id, { label: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Start time">
                    <Input
                      aria-label={`Shift ${index + 1} start time`}
                      type="time"
                      required
                      value={timing.start}
                      onChange={(e) =>
                        updateTiming(timing.id, { start: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="End time">
                    <Input
                      aria-label={`Shift ${index + 1} end time`}
                      type="time"
                      required
                      value={timing.end}
                      onChange={(e) =>
                        updateTiming(timing.id, { end: e.target.value })
                      }
                    />
                  </Field>
                  <div className="timing-row-actions">
                    <span className="timing-break-note muted text-sm">
                      1h break · {formatDuration(netMinutes)} work
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={timings.length <= 1}
                      aria-label={`Delete shift ${timing.label}`}
                      onClick={() => removeTiming(timing.id)}
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
          {timingError && (
            <p role="alert" className="form-error">
              {timingError}
            </p>
          )}
          <div className="form-actions">
            <Button type="submit">Save shift timings</Button>
          </div>
        </form>
      </Panel>
      <Panel
        title="Holidays"
        description="These dates are also shown in Calendar and excluded from payroll working days."
        action={
          <Button onClick={() => setEdit("new")}>
            <Plus size={16} />
            Add holiday
          </Button>
        }
      >
        <div className="settings-form config-records">
          {data.events
            .filter((e) => e.category === "Holiday")
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((event) => (
              <div className="config-record" key={event.id}>
                <div>
                  <strong>{event.title}</strong>
                  <p>
                    {prettyDate(event.date)} · {event.description}
                  </p>
                </div>
                <div className="row-actions">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit holiday ${event.title}`}
                    onClick={() => setEdit(event)}
                  >
                    <Pencil size={16} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete holiday ${event.title}`}
                    onClick={() => setRemove(event)}
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              </div>
            ))}
          {!data.events.some((e) => e.category === "Holiday") && (
            <Empty title="No holidays yet" />
          )}
        </div>
      </Panel>
      <LeaveTypes />
      <Modal
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title={edit === "new" ? "Add holiday" : "Edit holiday"}
        description="Holidays are shared with Calendar and Payroll."
      >
        {edit && (
          <EventForm
            key={typeof edit === "string" ? edit : edit.id}
            event={edit === "new" ? undefined : edit}
            date={today()}
            category="Holiday"
            close={() => setEdit(null)}
          />
        )}
      </Modal>
      <Modal
        open={!!remove}
        onOpenChange={(v) => !v && setRemove(null)}
        title="Delete holiday?"
        description="This date will follow the normal working-week settings again."
      >
        <p>{remove?.title}</p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (
                update((d) => ({
                  ...d,
                  events: d.events.filter((e) => e.id !== remove?.id),
                }))
              ) {
                setRemove(null);
                toast.success("Holiday deleted.");
              }
            }}
          >
            Delete holiday
          </Button>
        </div>
      </Modal>
    </>
  );
}
export function PayrollSettings() {
  const { data, update } = useHR();
  const [form, setForm] = useState(data.config.payroll);
  function save(e: FormEvent) {
    e.preventDefault();
    if (
      update((d) => ({
        ...d,
        config: {
          ...d.config,
          payroll: {
            ...d.config.payroll,
            payday: form.payday,
            overtimeEnabled: form.overtimeEnabled,
            overtimeRate: form.overtimeRate,
          },
        },
      }))
    )
      toast.success(
        "Payroll settings saved. Existing finalized payslips are unchanged.",
      );
  }
  return (
    <>
      <Panel
        title="Payroll settings"
        description="Monthly pay in INR. Payroll uses the configured working week and approved leave."
      >
        <form className="settings-form form-stack" onSubmit={save}>
          <div className="form-grid">
            <Field label="Monthly payday (1–31)">
              <Input
                aria-label="Monthly payday"
                type="number"
                required
                min="1"
                max="31"
                step="1"
                value={form.payday}
                onChange={(e) =>
                  setForm({ ...form, payday: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="Pay cycle">
              <Input aria-label="Pay cycle" readOnly value="Monthly · INR" />
            </Field>
          </div>
          <p className="muted text-sm">
            Use 31 for the last day of the month. Holidays and non-working days
            move payday to the previous working day.
          </p>
          <CheckField
            label="Enable overtime pay"
            checked={form.overtimeEnabled}
            onChange={(overtimeEnabled) =>
              setForm({ ...form, overtimeEnabled })
            }
          />
          <Field label="Overtime rate per hour (INR)">
            <Input
              className="config-number"
              aria-label="Overtime rate per hour"
              required
              type="number"
              min={form.overtimeEnabled ? "0.01" : "0"}
              step="any"
              disabled={!form.overtimeEnabled}
              value={form.overtimeRate}
              onChange={(e) =>
                setForm({ ...form, overtimeRate: Number(e.target.value) })
              }
            />
          </Field>
          <p className="muted text-sm">
            Enter overtime hours manually in each employee’s payroll review.
            Daily attendance does not track hours.
          </p>
          <div className="form-actions">
            <Button type="submit">Save payroll settings</Button>
          </div>
        </form>
      </Panel>
      <SalaryItems />
      {/* The key reloads its rows when salary items change. */}
      <CtcStructure
        key={data.config.payroll.items
          .map((i) => `${i.id}${i.name}${i.taxable}`)
          .join()}
      />
    </>
  );
}
function DataSettings() {
  const { data, restore, reset } = useHR();
  const [pending, setPending] = useState<HRData | null>(null);
  const [confirm, setConfirm] = useState(false);
  async function choose(file?: File) {
    if (!file) return;
    if (file.size > 5e6)
      return toast.error("Choose a backup smaller than 5 MB.");
    try {
      setPending(migrateData(JSON.parse(await file.text())));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Invalid backup file.",
      );
    }
  }
  return (
    <>
      <Panel
        title="Backup and restore"
        description="Download all records and settings, or restore a saved PLI backup."
      >
        <div className="settings-form form-stack">
          <p className="muted text-sm">
            Changes are saved in this browser. A backup includes employees,
            custom fields, attendance, leave, payroll, events, and settings.
            Uploaded document files are not included. Download them from
            Documents if you need a copy.
          </p>
          <div className="heading-actions">
            <Button
              variant="outline"
              onClick={() =>
                downloadText(
                  `pli-hr-backup-${today()}.json`,
                  JSON.stringify(data, null, 2),
                )
              }
            >
              <Download size={16} />
              Download backup
            </Button>
            <FileButton
              label="Backup file"
              accept=".json,application/json"
              onFile={choose}
            >
              <Upload size={16} />
              Choose backup
            </FileButton>
          </div>
        </div>
      </Panel>
      <Panel
        title="Reset sample data"
        description="Remove local changes and restore the original sample records."
      >
        <div className="settings-form">
          <Button variant="outline" onClick={() => setConfirm(true)}>
            <RotateCcw size={16} />
            Reset demo data
          </Button>
        </div>
      </Panel>
      <Modal
        open={!!pending}
        onOpenChange={(v) => !v && setPending(null)}
        title="Restore this backup?"
        description="This replaces all current records and settings, and deletes document files that are not in the backup's records. Download a backup of your current data first."
      >
        {pending && (
          <div className="info-strip">
            <span>
              {pending.settings.company} · {pending.employees.length} employees
              · {pending.attendance.length} attendance entries ·{" "}
              {pending.payrolls.length} payroll runs
            </span>
          </div>
        )}
        <div className="form-actions">
          <Button variant="outline" onClick={() => setPending(null)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (pending && restore(pending)) {
                setPending(null);
                toast.success("Backup restored.");
              }
            }}
          >
            Restore backup
          </Button>
        </div>
      </Modal>
      <Modal
        open={confirm}
        onOpenChange={setConfirm}
        title="Reset demo data?"
        description="All local edits will be replaced with the original sample data, and uploaded document files will be deleted."
      >
        <div className="form-actions">
          <Button variant="outline" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (reset()) setConfirm(false);
            }}
          >
            Reset demo data
          </Button>
        </div>
      </Modal>
    </>
  );
}
const settingsTabs = [
  { key: "organization", label: "Organization" },
  { key: "fields", label: "Fields" },
  { key: "attendance", label: "Attendance" },
  { key: "payroll", label: "Payroll" },
  { key: "approvals", label: "Approvals" },
  { key: "data", label: "Data" },
];
const subTabs: Record<string, { key: string; label: string }[]> = {
  organization: [
    { key: "departments", label: "Departments" },
    { key: "job-titles", label: "Job titles" },
    { key: "locations", label: "Locations" },
  ],
  fields: [
    { key: "custom", label: "Custom fields" },
    { key: "dropdowns", label: "Dropdown lists" },
  ],
  approvals: WORKFLOW_KINDS.map((k) => ({ ...k })),
};
/** Maps old /configuration?section=… and /settings?tab=… links to the new place. */
function legacyTarget(params: URLSearchParams): string | null {
  const rest = new URLSearchParams(params);
  const section = rest.get("section");
  const tab = rest.get("tab");
  rest.delete("section");
  rest.delete("tab");
  const go = (query: string) => {
    const extra = rest.toString();
    return `/settings?${query}${extra ? "&" + extra : ""}`;
  };
  if (tab === "company") return "/company";
  if (tab === "lists") return go("tab=organization");
  if (!section) return null;
  if (["departments", "job-titles", "locations"].includes(section))
    return go(`tab=organization&sub=${section}`);
  if (section === "dropdowns") return go("tab=fields&sub=dropdowns");
  if (section === "fields") return go("tab=fields&sub=custom");
  if (section === "attendance" || section === "payroll")
    return go(`tab=${section}`);
  return go("tab=organization");
}
function SettingsContent() {
  const params = useSearchParams();
  const router = useRouter();
  const target = legacyTarget(new URLSearchParams(params.toString()));
  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);
  if (target) return <p>Opening Settings…</p>;
  const requested = params.get("tab") ?? "organization";
  const tab = settingsTabs.some((t) => t.key === requested)
    ? requested
    : "organization";
  const subs = subTabs[tab];
  const sub =
    subs?.find((s) => s.key === params.get("sub"))?.key ?? subs?.[0].key;
  const area = ["employee", "attendance", "payroll"].includes(
    params.get("area") ?? "",
  )
    ? (params.get("area") as FieldScope)
    : "employee";
  return (
    <>
      <PageHeading
        title="Settings"
        description="How PLI works: organization lists, fields, attendance and payroll rules, and data backup."
      />
      <PageTabs
        tabs={settingsTabs}
        value={tab}
        label="Settings sections"
        href={(key) => `/settings?tab=${key}`}
      />
      {subs && (
        <PageTabs
          variant="pill"
          tabs={subs}
          value={sub!}
          label={`${settingsTabs.find((t) => t.key === tab)!.label} sections`}
          href={(key) => `/settings?tab=${tab}&sub=${key}`}
        />
      )}
      <div
        id="settings-panel"
        role="tabpanel"
        aria-label={settingsTabs.find((t) => t.key === tab)!.label}
        key={`${tab}-${sub ?? ""}-${area}-${params.get("list") ?? ""}`}
      >
        {tab === "organization" ? (
          <SetupLists
            fixedKind={
              sub === "job-titles"
                ? "roles"
                : sub === "locations"
                  ? "locations"
                  : "departments"
            }
          />
        ) : tab === "fields" ? (
          sub === "dropdowns" ? (
            <DropdownListsPanel initialList={params.get("list") ?? undefined} />
          ) : (
            <CustomFieldsPanel area={area} />
          )
        ) : tab === "attendance" ? (
          <AttendanceSettings />
        ) : tab === "payroll" ? (
          <PayrollSettings />
        ) : tab === "approvals" ? (
          <WorkflowSettings kind={sub as WorkflowKind} />
        ) : (
          <DataSettings />
        )}
      </div>
    </>
  );
}
export function SettingsPage() {
  return (
    <Suspense fallback={<p>Loading settings…</p>}>
      <SettingsContent />
    </Suspense>
  );
}

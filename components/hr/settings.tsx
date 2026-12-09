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
  Save,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHR } from "./provider";
import { PageHeading, Panel, Field, Modal, Empty } from "./shared";
import { CheckField, LeaveTypes, SalaryItems } from "./configuration";
import { EventForm } from "./calendar-page";
import {
  downloadText,
  migrateData,
  prettyDate,
  today,
  type CompanyEvent,
  type HRData,
} from "@/lib/hr";

function CompanySettings() {
  const { data, update } = useHR();
  const [form, setForm] = useState(data.settings);
  function save(e: FormEvent) {
    e.preventDefault();
    if (!form.company.trim() || !form.location.trim())
      return toast.error("Company name and location are required.");
    if (
      update((d) => ({
        ...d,
        settings: {
          ...d.settings,
          company: form.company.trim(),
          email: form.email.trim(),
          location: form.location.trim(),
        },
      }))
    )
      toast.success("Company settings saved.");
  }
  return (
    <Panel
      title="Company details"
      description="PLI company name, contact email, and office location."
    >
      <form className="settings-form form-stack" onSubmit={save}>
        <div className="form-grid">
          <Field label="Company name">
            <Input
              aria-label="Company name"
              required
              maxLength={150}
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
            />
          </Field>
          <Field label="Contact email">
            <Input
              aria-label="Contact email"
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Field>
          <Field label="Office location">
            <Input
              aria-label="Office location"
              required
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </Field>
          <Field label="Currency and time zone">
            <Input
              aria-label="Currency and time zone"
              readOnly
              value="INR · Asia/Kolkata"
            />
          </Field>
        </div>
        <div className="form-actions">
          <Button type="submit">
            <Save size={16} />
            Save settings
          </Button>
        </div>
      </form>
    </Panel>
  );
}
export function AttendanceSettings() {
  const { data, update } = useHR();
  const [form, setForm] = useState(data.config.attendance);
  const [edit, setEdit] = useState<CompanyEvent | "new" | null>(null);
  const [remove, setRemove] = useState<CompanyEvent | null>(null);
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
            Paid leave types share this annual allowance. Weekends and holidays
            never require attendance for payroll.
          </p>
          <div className="form-actions">
            <Button type="submit">Save attendance settings</Button>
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
            <label className="outline-link">
              <Upload size={16} />
              Choose backup
              <input
                aria-label="Backup file"
                className="sr-only"
                type="file"
                accept=".json,application/json"
                onChange={async (e) => {
                  await choose(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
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
        description="This replaces all current records and settings. Download a backup of your current data first."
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
        description="All local edits will be replaced with the original sample data."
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
const legacySections: Record<string, string> = {
  attendance: "attendance",
  payroll: "payroll",
  fields: "fields",
  lists: "departments",
};
function SettingsContent() {
  const params = useSearchParams();
  const router = useRouter();
  const requested = params.get("tab") ?? "company";
  const legacy = legacySections[requested];
  const tab = requested === "data" ? "data" : "company";
  useEffect(() => {
    if (legacy) router.replace("/configuration?section=" + legacy);
  }, [legacy, router]);
  if (legacy) return <p>Opening Configuration…</p>;
  return (
    <>
      <PageHeading
        title="Settings"
        description="Company details and data backup."
      />
      <div
        className="settings-tabs"
        role="tablist"
        aria-label="Settings sections"
      >
        {[
          { key: "company", label: "Company" },
          { key: "data", label: "Data" },
        ].map((t) => (
          <button
            key={t.key}
            id={"tab-" + t.key}
            role="tab"
            aria-selected={tab === t.key}
            aria-controls="settings-panel"
            onClick={() =>
              router.push("/settings?tab=" + t.key, { scroll: false })
            }
          >
            {t.label}
          </button>
        ))}
      </div>
      <div
        id="settings-panel"
        role="tabpanel"
        aria-labelledby={"tab-" + tab}
        key={tab}
      >
        {tab === "company" ? <CompanySettings /> : <DataSettings />}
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

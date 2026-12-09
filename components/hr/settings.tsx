"use client";

import { useState, type FormEvent } from "react";
import { Building2, Save, RotateCcw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHR } from "./provider";
import { PageHeading, Panel, Field, Modal } from "./shared";
import { type Settings } from "@/lib/hr";

export function SettingsPage() {
  const { data, update, reset } = useHR();
  const [form, setForm] = useState<Settings>(data.settings);
  const [confirm, setConfirm] = useState(false);
  function save(e: FormEvent) {
    e.preventDefault();
    if (!form.company.trim() || !form.location.trim())
      return toast.error("Company name and location are required.");
    if (
      [form.allowance, form.deduction].some(
        (n) => !Number.isFinite(n) || n < 0 || !Number.isInteger(n),
      )
    )
      return toast.error("Enter nonnegative whole rupees for salary defaults.");
    update((d) => ({
      ...d,
      settings: {
        ...form,
        company: form.company.trim(),
        location: form.location.trim(),
        email: form.email.trim(),
      },
    }));
    toast.success("Workspace settings saved.");
  }
  return (
    <>
      <PageHeading
        title="Settings"
        description="Update company details and default salary amounts."
      />
      <div className="settings-layout">
        <div>
          <Panel
            title="Company profile"
            description="Company name, contact details, and office location."
            action={<Building2 size={20} className="text-muted-foreground" />}
          >
            <form onSubmit={save} className="settings-form form-stack">
              <div className="form-grid">
                <Field label="Company name">
                  <Input
                    aria-label="Company name"
                    required
                    value={form.company}
                    onChange={(e) =>
                      setForm({ ...form, company: e.target.value })
                    }
                  />
                </Field>
                <Field label="Contact email">
                  <Input
                    aria-label="Contact email"
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      setForm({ ...form, email: e.target.value })
                    }
                  />
                </Field>
                <Field label="Office location">
                  <Input
                    aria-label="Office location"
                    required
                    value={form.location}
                    onChange={(e) =>
                      setForm({ ...form, location: e.target.value })
                    }
                  />
                </Field>
                <Field label="Currency & pay cycle">
                  <Input
                    aria-label="Currency and pay cycle"
                    readOnly
                    value="INR (₹) · Monthly"
                  />
                </Field>
              </div>
              <div className="form-divider">
                <span>DEFAULT SALARY COMPONENTS</span>
              </div>
              <p className="muted text-sm">
                Applied when creating new employee profiles. Existing employee
                salaries and payroll drafts keep their recorded amounts.
              </p>
              <div className="form-grid">
                <Field label="Default monthly allowance (INR)">
                  <Input
                    aria-label="Default monthly allowance"
                    required
                    type="number"
                    min="0"
                    step="1"
                    value={form.allowance}
                    onChange={(e) =>
                      setForm({ ...form, allowance: Number(e.target.value) })
                    }
                  />
                </Field>
                <Field label="Default monthly deduction (INR)">
                  <Input
                    aria-label="Default monthly deduction"
                    required
                    type="number"
                    min="0"
                    step="1"
                    value={form.deduction}
                    onChange={(e) =>
                      setForm({ ...form, deduction: Number(e.target.value) })
                    }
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
          <Panel
            title="Demo data"
            description="Restore the original sample records."
          >
            <div className="reset-section">
              <div>
                <strong>Reset your workspace</strong>
                <p>
                  Removes your local edits and restores the original demo
                  records.
                </p>
              </div>
              <Button variant="outline" onClick={() => setConfirm(true)}>
                <RotateCcw size={16} />
                Reset demo data
              </Button>
            </div>
          </Panel>
        </div>
        <Panel title="Demo information">
          <div className="settings-info">
            <span className="big-icon">
              <ShieldCheck size={30} />
            </span>
            <h3>Sample data</h3>
            <p>This is a frontend demo. Changes are saved in this browser.</p>
            <dl>
              <div>
                <dt>Workspace role</dt>
                <dd>HR administrator</dd>
              </div>
              <div>
                <dt>Time zone</dt>
                <dd>Asia/Kolkata</dd>
              </div>
              <div>
                <dt>Leave policy</dt>
                <dd>24 calendar days / year</dd>
              </div>
              <div>
                <dt>Payroll deductions</dt>
                <dd>Illustrative amounts</dd>
              </div>
            </dl>
          </div>
        </Panel>
      </div>
      <Modal
        open={confirm}
        onOpenChange={setConfirm}
        title="Reset demo data?"
        description="This removes all employee edits, events, attendance changes, leave requests, and payroll runs saved on this device."
      >
        <p className="muted">
          This action cannot be undone. The original fictional demo data will be
          restored.
        </p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              reset();
              setForm({
                company: "PLI",
                email: "people@PLIteam",
                location: "Bengaluru, India",
                allowance: 8000,
                deduction: 2500,
              });
              setConfirm(false);
            }}
          >
            Reset demo data
          </Button>
        </div>
      </Modal>
    </>
  );
}

"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { ImageIcon, Save, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHR } from "./provider";
import { CheckField } from "./configuration";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker, Field, FileButton, FilterSelect, PageHeading, Panel, Status } from "./shared";
import {
  cleanCompanyProfile,
  companyProfileErrors,
  emptyCompanyProfile,
  emptyKyc,
  INDIAN_STATES,
  KYC_STATUSES,
  kycError,
  newOrgId,
  today,
  REGISTRATIONS,
  type CompanyField,
  type CompanyKyc,
  type CompanyProfile,
} from "@/lib/hr";

/** Shrinks a logo so it fits comfortably in browser storage. */
async function readLogo(file: File) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 320 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas
    .getContext("2d")!
    .drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/png");
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="company-section">
      <div>
        <h3>{title}</h3>
        <p className="muted text-sm">{description}</p>
      </div>
      {children}
    </section>
  );
}

function CompanyDetails() {
  const { data, update } = useHR();
  const [form, setForm] = useState(data.settings);
  const [profile, setProfile] = useState<CompanyProfile>(
    data.settings.profile ?? emptyCompanyProfile(),
  );
  const [kyc, setKyc] = useState<CompanyKyc>(data.settings.kyc ?? emptyKyc());
  const [errors, setErrors] = useState<Partial<Record<CompanyField, string>>>(
    {},
  );
  function change(field: CompanyField, patch: Partial<CompanyProfile>) {
    setProfile((p) => ({ ...p, ...patch }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }
  function save(e: FormEvent) {
    e.preventDefault();
    if (!form.company.trim() || !form.location.trim())
      return toast.error("Company name and location are required.");
    const cleaned = cleanCompanyProfile(profile);
    const found = companyProfileErrors(cleaned);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`company-${first}`)?.focus();
      return toast.error("Check the highlighted company details.");
    }
    const kycProblem = kycError(kyc);
    if (kycProblem) return toast.error(kycProblem);
    if (kyc.verifiedOn > today())
      return toast.error("The KYC verified date cannot be in the future.");
    if (
      update((d) => ({
        ...d,
        settings: {
          ...d.settings,
          company: form.company.trim(),
          email: form.email.trim(),
          location: form.location.trim(),
          profile: cleaned,
          orgId: d.settings.orgId ?? newOrgId(),
          kyc: { ...kyc, note: kyc.note.trim() },
        },
      }))
    ) {
      setProfile(cleaned);
      toast.success("Company settings saved.");
    }
  }
  async function chooseLogo(file?: File) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
      return toast.error("Choose a PNG, JPG or WebP logo.");
    if (file.size > 5e6) return toast.error("Choose a logo smaller than 5 MB.");
    try {
      change("logo", { logo: await readLogo(file) });
    } catch {
      toast.error("This image could not be read. Try another file.");
    }
  }
  function message(field: CompanyField) {
    return (
      errors[field] && (
        <p id={`company-${field}-error`} role="alert" className="field-error">
          {errors[field]}
        </p>
      )
    );
  }
  function invalid(field: CompanyField) {
    return {
      id: `company-${field}`,
      "aria-invalid": !!errors[field],
      "aria-describedby": errors[field] ? `company-${field}-error` : undefined,
    };
  }
  function textField(
    field: Exclude<keyof CompanyProfile, "registrations" | "logo" | "state">,
    label: string,
    options: { placeholder?: string; maxLength?: number; code?: boolean } = {},
  ) {
    return (
      <Field label={label}>
        <Input
          {...invalid(field)}
          aria-label={label}
          placeholder={options.placeholder}
          maxLength={options.maxLength ?? 150}
          value={profile[field]}
          onChange={(e) =>
            change(field, {
              [field]: options.code
                ? e.target.value.toUpperCase()
                : e.target.value,
            })
          }
        />
        {message(field)}
      </Field>
    );
  }
  return (
    <Panel
      title="Company details"
      description="Only the name, contact email and office location are required."
    >
      <form className="settings-form form-stack" onSubmit={save}>
        <Section title="Basic details" description="Who you are and how to reach you.">
          <Field label="Company logo">
            <div className="company-logo">
              <span className="company-logo-preview">
                {profile.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local data URL
                  <img src={profile.logo} alt="Company logo" />
                ) : (
                  <ImageIcon size={22} />
                )}
              </span>
              <FileButton
                label="Company logo file"
                accept="image/png,image/jpeg,image/webp"
                onFile={chooseLogo}
              >
                <Upload size={16} />
                {profile.logo ? "Change logo" : "Choose logo"}
              </FileButton>
              {profile.logo && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => change("logo", { logo: "" })}
                >
                  <Trash2 size={16} />
                  Remove logo
                </Button>
              )}
            </div>
            <p className="muted text-sm">PNG, JPG or WebP, up to 5 MB.</p>
            {message("logo")}
          </Field>
          <Field label="Org ID">
            <Input
              aria-label="Org ID"
              readOnly
              value={data.settings.orgId ?? "Created when you first save"}
            />
          </Field>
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
        </Section>
        <Section title="Registered address" description="The address on your company registration.">
          {textField("addressLine1", "Address line 1")}
          {textField("addressLine2", "Address line 2 (optional)")}
          {textField("city", "City")}
          <Field label="State">
            <FilterSelect
              label="State"
              value={profile.state}
              onChange={(state) => change("state", { state })}
              options={[
                { value: "", label: "Choose a state" },
                ...INDIAN_STATES,
              ]}
            />
            {message("state")}
          </Field>
          {textField("pincode", "PIN code", { placeholder: "560001", maxLength: 7 })}
        </Section>
        <Section title="Tax details" description="Your company's own tax numbers.">
          {textField("pan", "PAN", { placeholder: "ABCDE1234F", maxLength: 15, code: true })}
          {textField("tan", "TAN", { placeholder: "ABCD12345E", maxLength: 15, code: true })}
          {textField("gstin", "GSTIN", { placeholder: "29ABCDE1234F1Z5", maxLength: 20, code: true })}
        </Section>
        <Section title="KYC" description="Your own record of the company's verification. PLI does not check it with an outside service.">
          <Field label="KYC status">
            <FilterSelect
              label="KYC status"
              value={kyc.status}
              onChange={(value) => {
                const status = value as CompanyKyc["status"];
                setKyc({
                  ...kyc,
                  status,
                  verifiedOn: status === "Verified" ? kyc.verifiedOn || today() : "",
                });
              }}
              options={[...KYC_STATUSES]}
            />
          </Field>
          {kyc.status === "Verified" && (
            <Field label="Verified on">
              <DatePicker
                label="Verified on"
                value={kyc.verifiedOn}
                onChange={(verifiedOn) => setKyc({ ...kyc, verifiedOn })}
              />
            </Field>
          )}
          <Field label="KYC note (optional)">
            <Textarea
              aria-label="KYC note"
              maxLength={300}
              value={kyc.note}
              onChange={(e) => setKyc({ ...kyc, note: e.target.value })}
            />
          </Field>
        </Section>
        <Section
          title="Statutory registrations"
          description="Tick the ones your company is registered for. This only saves the numbers. It does not add deductions to payroll."
        >
          {REGISTRATIONS.map(({ key, label, numberLabel }) => {
            const item = profile.registrations[key];
            const set = (patch: Partial<typeof item>) =>
              change(key, {
                registrations: {
                  ...profile.registrations,
                  [key]: { ...item, ...patch },
                },
              });
            return (
              <div className="company-registration" key={key}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                <CheckField
                  label={label}
                  checked={item.enabled}
                  onChange={(enabled) => set({ enabled })}
                />
                <Status value={item.enabled ? "Enabled" : "Not set (disabled)"} />
                </div>
                {item.enabled && (
                  <Field label={numberLabel}>
                    <Input
                      {...invalid(key)}
                      aria-label={numberLabel}
                      maxLength={30}
                      value={item.number}
                      onChange={(e) =>
                        set({ number: e.target.value.toUpperCase() })
                      }
                    />
                    {message(key)}
                  </Field>
                )}
              </div>
            );
          })}
        </Section>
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

export function CompanyPage() {
  return (
    <>
      <PageHeading
        title="Company"
        description="Your organization's details, address, tax numbers and registrations."
      />
      <CompanyDetails />
    </>
  );
}

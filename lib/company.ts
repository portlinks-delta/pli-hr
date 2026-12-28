export const REGISTRATIONS = [
  { key: "pf", label: "Provident Fund (PF)", numberLabel: "PF establishment code" },
  { key: "esic", label: "Employees' State Insurance (ESIC)", numberLabel: "ESIC employer code" },
  { key: "pt", label: "Professional Tax (PT)", numberLabel: "PT registration number" },
  { key: "lwf", label: "Labour Welfare Fund (LWF)", numberLabel: "LWF registration number" },
] as const;
export type RegistrationKey = (typeof REGISTRATIONS)[number]["key"];

export type CompanyProfile = {
  /** A small PNG, JPEG or WebP data URL, or "" for no logo. */
  logo: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  pan: string;
  tan: string;
  gstin: string;
  registrations: Record<RegistrationKey, { enabled: boolean; number: string }>;
};
export type CompanyField =
  | Exclude<keyof CompanyProfile, "registrations">
  | RegistrationKey;

export const KYC_STATUSES = ["Not started", "In progress", "Verified"] as const;
/** Kept by hand. Nothing is checked with an outside service. */
export type CompanyKyc = {
  status: (typeof KYC_STATUSES)[number];
  verifiedOn: string;
  note: string;
};
export const emptyKyc = (): CompanyKyc => ({
  status: "Not started",
  verifiedOn: "",
  note: "",
});
/** The first problem with KYC details, or "". */
export function kycError(value: unknown) {
  const k = value as CompanyKyc | null;
  if (
    !k ||
    !KYC_STATUSES.includes(k.status) ||
    typeof k.verifiedOn !== "string" ||
    typeof k.note !== "string" ||
    k.note.length > 300
  )
    return "Invalid KYC details.";
  if (k.status !== "Verified")
    return k.verifiedOn ? "Only a verified KYC has a verified date." : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(k.verifiedOn)
    ? ""
    : "Choose the date KYC was verified.";
}
export const newOrgId = () =>
  String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));

export const INDIAN_STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh",
  "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat",
  "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand",
  "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh",
  "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
  "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
];
export const MAX_LOGO_LENGTH = 600_000;

export function emptyCompanyProfile(): CompanyProfile {
  const none = () => ({ enabled: false, number: "" });
  return {
    logo: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    pincode: "",
    pan: "",
    tan: "",
    gstin: "",
    registrations: { pf: none(), esic: none(), pt: none(), lwf: none() },
  };
}

/** Trims text, removes separators from official numbers, and clears unused registrations. */
export function cleanCompanyProfile(p: CompanyProfile): CompanyProfile {
  const code = (v: string) => v.replace(/[\s/-]/g, "").toUpperCase();
  const registrations = { ...p.registrations };
  for (const { key } of REGISTRATIONS) {
    const { enabled, number } = registrations[key];
    // PT and LWF formats differ by state, so their separators are kept.
    const value =
      key === "pf" || key === "esic" ? code(number) : number.trim().toUpperCase();
    registrations[key] = { enabled, number: enabled ? value : "" };
  }
  return {
    ...p,
    addressLine1: p.addressLine1.trim(),
    addressLine2: p.addressLine2.trim(),
    city: p.city.trim(),
    pincode: code(p.pincode),
    pan: code(p.pan),
    tan: code(p.tan),
    gstin: code(p.gstin),
    registrations,
  };
}

const formats: Record<RegistrationKey, { test: RegExp; message: string }> = {
  pf: {
    test: /^[A-Z]{5}\d{10}$/,
    message: "PF code should be 5 letters and 10 digits, like KDMAL0012345000.",
  },
  esic: { test: /^\d{17}$/, message: "ESIC code should be 17 digits." },
  pt: {
    test: /^[A-Z0-9][A-Z0-9 /-]{2,29}$/,
    message: "Enter the PT number as shown on your certificate.",
  },
  lwf: {
    test: /^[A-Z0-9][A-Z0-9 /-]{2,29}$/,
    message: "Enter the LWF number as shown on your certificate.",
  },
};

/** Problems in a cleaned profile, by field. Everything is optional until it is filled in. */
export function companyProfileErrors(
  p: CompanyProfile,
): Partial<Record<CompanyField, string>> {
  const errors: Partial<Record<CompanyField, string>> = {};
  if (
    p.logo &&
    (p.logo.length > MAX_LOGO_LENGTH ||
      !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(p.logo))
  )
    errors.logo = "Choose a PNG, JPG or WebP logo.";
  if (p.state && !INDIAN_STATES.includes(p.state))
    errors.state = "Choose a state from the list.";
  if (p.pincode && !/^[1-9]\d{5}$/.test(p.pincode))
    errors.pincode = "PIN code should be 6 digits.";
  if (p.pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(p.pan))
    errors.pan = "PAN should look like ABCDE1234F.";
  if (p.tan && !/^[A-Z]{4}\d{5}[A-Z]$/.test(p.tan))
    errors.tan = "TAN should look like ABCD12345E.";
  if (p.gstin) {
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]{3}$/.test(p.gstin))
      errors.gstin = "GSTIN should be 15 characters, like 29ABCDE1234F1Z5.";
    else if (p.pan && !errors.pan && p.gstin.slice(2, 12) !== p.pan)
      errors.gstin = "This GSTIN does not contain the PAN entered above.";
  }
  for (const { key, numberLabel } of REGISTRATIONS) {
    const { enabled, number } = p.registrations[key];
    if (!enabled) continue;
    if (!number) errors[key] = `Enter the ${numberLabel}, or untick this.`;
    else if (!formats[key].test.test(number)) errors[key] = formats[key].message;
  }
  return errors;
}

/** Checks the shape of saved or restored data before the field rules run. */
export function isCompanyProfile(value: unknown): value is CompanyProfile {
  if (typeof value !== "object" || value === null) return false;
  const p = value as Record<string, unknown>;
  const regs = p.registrations as Record<string, unknown> | null | undefined;
  return (
    Object.entries(emptyCompanyProfile()).every(
      ([key, empty]) =>
        typeof empty !== "string" ||
        (typeof p[key] === "string" &&
          (key === "logo" || (p[key] as string).length <= 200)),
    ) &&
    typeof regs === "object" &&
    regs !== null &&
    REGISTRATIONS.every(({ key }) => {
      const r = regs[key] as { enabled?: unknown; number?: unknown } | null;
      return typeof r?.enabled === "boolean" && typeof r.number === "string";
    })
  );
}

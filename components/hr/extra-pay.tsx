"use client";

import { useState, type FormEvent } from "react";
import { Check, Clock3, Eye, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { deleteFiles, saveFiles } from "@/lib/file-store";
import { FilePreview } from "./documents";
import { Lines, toNumber } from "./loans";
import { useHR } from "./provider";
import {
  DatePicker,
  Empty,
  Field,
  FileButton,
  FilterSelect,
  Modal,
  MonthPicker,
  PageHeading,
  Panel,
  Person,
  SearchInput,
  SearchSelect,
  Status,
} from "./shared";
import {
  DOCUMENT_ACCEPT,
  documentFileError,
  EXTRA_PAY_LIMITS,
  EXTRA_PAY_STATES,
  EXTRA_PAY_TYPES,
  extraPayError,
  extraPaySummary,
  fileSizeLabel,
  money,
  monthLabel,
  prettyDate,
  today,
  type Employee,
  type ExtraPay,
  type ExtraPayKind,
} from "@/lib/hr";

const TEXT = {
  reimbursement: {
    title: "Reimbursements",
    one: "reimbursement",
    many: "reimbursements",
    description: "Review expense claims and pay them back through payroll.",
    list: "Employees can also send claims from My Pay. Approved claims are paid in full.",
    add: "Add reimbursement",
    addNote: "The claim starts as pending. It is paid only after it is approved.",
    type: "Category",
    note: "Note (optional)",
    month: "Pay in payroll for",
    approve:
      "It will be added to this month's payroll. If that payroll is already finalized, it goes into the next one.",
    emptyMine: "Add a claim with its bill to get an expense paid back.",
  },
  advance: {
    title: "Advance Salary",
    one: "salary advance",
    many: "salary advances",
    description: "Give salary in advance and recover it through monthly payroll.",
    list: "Advances have no interest. Outstanding goes down when payroll is finalized.",
    add: "Add salary advance",
    addNote:
      "The advance starts as pending. It is recovered only after it is approved.",
    type: "Type",
    note: "Reason (optional)",
    month: "Recover from",
    approve:
      "It will be deducted in payroll from this month. This does not transfer money to the employee.",
    emptyMine: "Salary advances given by the company appear here.",
  },
  "one-time": {
    title: "One-time Payment",
    one: "one-time payment",
    many: "one-time payments",
    description: "Pay an incentive, bonus or other single amount through payroll.",
    list: "Approved payments are added in full to the chosen month's payroll.",
    add: "Add one-time payment",
    addNote: "The payment starts as pending. It is paid only after it is approved.",
    type: "Payment type",
    note: "Note (optional)",
    month: "Pay in payroll for",
    approve:
      "It will be added to this month's payroll. If that payroll is already finalized, it goes into the next one.",
    emptyMine: "",
  },
} satisfies Record<ExtraPayKind, Record<string, string>>;

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** `ownerId` fixes the employee, for someone sending their own claim. */
function ExtraPayForm({
  kind,
  ownerId,
  onSaved,
  close,
}: {
  kind: ExtraPayKind;
  ownerId?: string;
  onSaved: () => void;
  close: () => void;
}) {
  const { data, update } = useHR();
  const text = TEXT[kind];
  const claim = kind === "reimbursement";
  const advance = kind === "advance";
  const [employeeId, setEmployeeId] = useState(ownerId ?? "");
  const [type, setType] = useState(EXTRA_PAY_TYPES[kind][0]);
  const [amount, setAmount] = useState("");
  const [months, setMonths] = useState("1");
  const [month, setMonth] = useState(today().slice(0, 7));
  const [note, setNote] = useState("");
  const [billDate, setBillDate] = useState(today());
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const employees = data.employees
    .filter((e) => e.status === "Active")
    .sort((a, b) => a.name.localeCompare(b.name));
  const rupees = toNumber(amount);
  const instalments = advance ? toNumber(months) : 1;
  const monthly = Math.ceil(rupees / instalments);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!data.employees.some((e) => e.id === employeeId))
      return setError("Choose an employee from the list.");
    const record: ExtraPay = {
      id: crypto.randomUUID(),
      employeeId,
      kind,
      type,
      amount: rupees,
      month,
      months: instalments,
      note: note.trim(),
      status: "Pending",
      ...(claim &&
        file && {
          bill: { date: billDate, fileName: file.name, size: file.size },
        }),
      createdOn: today(),
    };
    const problem =
      extraPayError(record) ||
      (claim && billDate > today() ? "The bill date cannot be in the future." : "");
    if (problem) return setError(problem);
    setError("");
    if (file) {
      setSaving(true);
      try {
        await saveFiles([{ id: record.id, file }]);
      } catch {
        return setError(
          "Could not store the bill. Browser storage is full or unavailable.",
        );
      } finally {
        setSaving(false);
      }
    }
    if (!update((d) => ({ ...d, extraPay: [record, ...(d.extraPay ?? [])] }))) {
      if (file) await deleteFiles([record.id]).catch(() => {});
      return;
    }
    toast.success(
      ownerId ? "Claim sent for approval." : `${capital(text.one)} added as pending.`,
    );
    onSaved();
  }

  return (
    <form className="form-stack" onSubmit={save}>
      {!ownerId && (
        <Field label="Employee">
          <SearchSelect
            label="Employee"
            placeholder="Search by name or employee number"
            value={employeeId}
            onChange={setEmployeeId}
            options={employees.map((e) => ({
              value: e.id,
              label: `${e.name} (${e.code ?? e.id})`,
            }))}
          />
        </Field>
      )}
      {!advance && (
        <Field label={text.type}>
          <FilterSelect
            label={text.type}
            value={type}
            onChange={setType}
            options={EXTRA_PAY_TYPES[kind]}
          />
        </Field>
      )}
      <Field label="Amount (INR)">
        <Input
          aria-label="Amount (INR)"
          required
          type="number"
          min="1"
          max={EXTRA_PAY_LIMITS.amount}
          step="1"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </Field>
      {advance && (
        <Field label="Recover in how many months">
          <Input
            aria-label="Recover in how many months"
            required
            type="number"
            min="1"
            max={EXTRA_PAY_LIMITS.months}
            step="1"
            value={months}
            onChange={(e) => setMonths(e.target.value)}
          />
        </Field>
      )}
      {claim ? (
        <>
          <Field label="Bill date">
            <DatePicker label="Bill date" value={billDate} onChange={setBillDate} />
          </Field>
          <Field label="Bill">
            <div className="document-file">
              <FileButton
                label="Bill file"
                accept={DOCUMENT_ACCEPT}
                onFile={(chosen) => {
                  const problem = documentFileError(chosen);
                  setFile(problem ? null : chosen);
                  setError(problem);
                }}
              >
                <Upload size={16} />
                {file ? "Change file" : "Choose file"}
              </FileButton>
              <span className="muted text-sm">
                {file
                  ? `${file.name} · ${fileSizeLabel(file.size)}`
                  : "PDF, JPG or PNG, up to 5 MB."}
              </span>
            </div>
          </Field>
        </>
      ) : (
        <Field label={text.month}>
          <MonthPicker label={text.month} value={month} onChange={setMonth} />
        </Field>
      )}
      <Field label={text.note}>
        <Input
          aria-label={text.note}
          maxLength={EXTRA_PAY_LIMITS.note}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      {advance && Number.isFinite(monthly) && monthly > 0 && (
        <Lines rows={[["Monthly recovery", `${money(monthly)} × ${instalments}`]]} />
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <div className="form-actions">
        <Button type="button" variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {ownerId ? "Send claim" : "Add as pending"}
        </Button>
      </div>
    </form>
  );
}

function ExtraPayDetails({ item }: { item: ExtraPay }) {
  const { data } = useHR();
  const text = TEXT[item.kind];
  const s = extraPaySummary(data, item);
  const advance = item.kind === "advance";
  const rows: [string, string][] = [
    ["Status", s.state],
    ["Amount", money(item.amount)],
  ];
  if (!advance) rows.push([text.type, item.type]);
  if (item.bill) rows.push(["Bill date", prettyDate(item.bill.date)]);
  if (item.kind !== "reimbursement" || item.status === "Approved")
    rows.push([text.month, monthLabel(item.month)]);
  if (advance)
    rows.push(
      ["Monthly recovery", `${money(s.instalment)} × ${item.months}`],
      ["Recovered", money(s.done)],
      ["Outstanding", money(s.outstanding)],
    );
  rows.push([advance ? "Reason" : "Note", item.note || "—"]);
  if (item.status === "Rejected")
    rows.push(["Reason for rejection", item.rejectReason || "—"]);
  rows.push(["Added", prettyDate(item.createdOn)]);
  return (
    <>
      {item.bill && <FilePreview id={item.id} fileName={item.bill.fileName} />}
      <Lines rows={rows} />
      {item.status === "Approved" && (
        <div className="salary-breakdown">
          <h3>{advance ? "Recoveries" : "Paid in payroll"}</h3>
          {s.entries.map((e) => (
            <div key={e.month}>
              <span>{monthLabel(e.month)}</span>
              <strong>{money(e.amount)}</strong>
            </div>
          ))}
          {!s.entries.length && (
            <p className="muted text-sm">
              Not yet. This updates when payroll is finalized.
            </p>
          )}
        </div>
      )}
    </>
  );
}

type Action = "view" | "approve" | "reject" | "remove";

/** The table and its dialogs. `mine` is the employee's own view, without HR actions. */
function ExtraPayList({
  kind,
  items,
  mine = false,
  empty,
}: {
  kind: ExtraPayKind;
  items: ExtraPay[];
  mine?: boolean;
  empty: { title: string; description: string };
}) {
  const { data, update } = useHR();
  const [dialog, setDialog] = useState<{ action: Action; item: ExtraPay } | null>(
    null,
  );
  const [month, setMonth] = useState("");
  const [reason, setReason] = useState("");
  const text = TEXT[kind];
  const advance = kind === "advance";
  const claim = kind === "reimbursement";
  const owner = (id?: string) => data.employees.find((e) => e.id === id);
  const item = dialog?.item;
  const close = () => setDialog(null);
  const open = (action: Action, target: ExtraPay) => {
    setMonth(claim ? today().slice(0, 7) : target.month);
    setReason("");
    setDialog({ action, item: target });
  };
  const change = (fields: Partial<ExtraPay>, message: string) => {
    if (
      item &&
      update((d) => ({
        ...d,
        extraPay: d.extraPay?.map((p) =>
          p.id === item.id ? { ...p, ...fields } : p,
        ),
      }))
    ) {
      close();
      toast.success(message);
    }
  };
  const modal = (action: Action) => ({
    open: dialog?.action === action,
    onOpenChange: (next: boolean) => {
      if (!next) close();
    },
  });
  const summaryLines: [string, string][] = item
    ? [
        ["Employee", owner(item.employeeId)?.name ?? "Unknown"],
        ...(advance ? [] : [[text.type, item.type] as [string, string]]),
        ["Amount", money(item.amount)],
      ]
    : [];

  return (
    <>
      {items.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              {!mine && <TableHead>Name</TableHead>}
              <TableHead>{advance ? "Reason" : text.type}</TableHead>
              <TableHead>Amount</TableHead>
              {advance && <TableHead>Outstanding</TableHead>}
              {advance && <TableHead>Monthly recovery</TableHead>}
              {claim && <TableHead>Bill date</TableHead>}
              <TableHead>{advance ? "Recover from" : "Payroll month"}</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((p, i) => {
              const s = extraPaySummary(data, p);
              const who = owner(p.employeeId);
              const label = `${advance ? "advance" : p.type} of ${money(p.amount)}${mine ? "" : ` for ${who?.name}`}`;
              const pending = p.status === "Pending";
              const month = s.entries[0]?.month ?? p.month;
              return (
                <TableRow key={p.id}>
                  {!mine && (
                    <TableCell>
                      <Person
                        name={who?.name ?? "Unknown"}
                        subtitle={who?.code ?? who?.id}
                        index={i}
                      />
                    </TableCell>
                  )}
                  <TableCell>{advance ? p.note || "—" : p.type}</TableCell>
                  <TableCell className="font-semibold">{money(p.amount)}</TableCell>
                  {advance && <TableCell>{money(s.outstanding)}</TableCell>}
                  {advance && <TableCell>{money(s.instalment)}</TableCell>}
                  {claim && (
                    <TableCell>{p.bill ? prettyDate(p.bill.date) : "—"}</TableCell>
                  )}
                  <TableCell>
                    {claim && p.status !== "Approved"
                      ? "—"
                      : monthLabel(advance ? p.month : month)}
                  </TableCell>
                  <TableCell>
                    <Status value={s.state} />
                  </TableCell>
                  <TableCell>
                    <div className="row-actions">
                      {!mine && pending && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Approve ${label}`}
                          onClick={() => open("approve", p)}
                        >
                          <Check size={15} />
                        </Button>
                      )}
                      {!mine && pending && claim && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Reject ${label}`}
                          onClick={() => open("reject", p)}
                        >
                          <X size={15} />
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`View ${label}`}
                        onClick={() => open("view", p)}
                      >
                        <Eye size={15} />
                      </Button>
                      {(mine ? claim && pending : s.done === 0) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Remove ${label}`}
                          onClick={() => open("remove", p)}
                        >
                          <Trash2 size={15} />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : (
        <Empty {...empty} />
      )}
      <Modal
        {...modal("view")}
        title={capital(text.one)}
        description={owner(item?.employeeId)?.name ?? "Details"}
      >
        {item && <ExtraPayDetails item={item} />}
      </Modal>
      <Modal
        {...modal("approve")}
        title={`Approve ${text.one}?`}
        description={text.approve}
      >
        <Lines
          rows={
            claim || !item
              ? summaryLines
              : [
                  ...summaryLines,
                  ...(advance
                    ? [
                        [
                          "Monthly recovery",
                          `${money(extraPaySummary(data, item).instalment)} × ${item.months}`,
                        ] as [string, string],
                      ]
                    : []),
                  [text.month, monthLabel(item.month)],
                ]
          }
        />
        {claim && (
          <Field label={text.month}>
            <MonthPicker label={text.month} value={month} onChange={setMonth} />
          </Field>
        )}
        <div className="form-actions">
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            onClick={() =>
              change({ status: "Approved", month }, `${capital(text.one)} approved.`)
            }
          >
            Approve
          </Button>
        </div>
      </Modal>
      <Modal
        {...modal("reject")}
        title={`Reject ${text.one}?`}
        description="It will not be paid. The employee sees the reason in My Pay."
      >
        <Lines rows={summaryLines} />
        <Field label="Reason (optional)">
          <Input
            aria-label="Reason (optional)"
            maxLength={EXTRA_PAY_LIMITS.note}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <div className="form-actions">
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() =>
              change(
                { status: "Rejected", rejectReason: reason.trim() },
                `${capital(text.one)} rejected.`,
              )
            }
          >
            Reject
          </Button>
        </div>
      </Modal>
      <Modal
        {...modal("remove")}
        title={`Remove ${text.one}?`}
        description={`This deletes the record${claim ? " and its bill" : ""}.`}
      >
        <Lines rows={summaryLines} />
        <div className="form-actions">
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (
                item &&
                update((d) => ({
                  ...d,
                  extraPay: d.extraPay?.filter((p) => p.id !== item.id),
                }))
              ) {
                close();
                toast.success(`${capital(text.one)} removed.`);
              }
            }}
          >
            Remove
          </Button>
        </div>
      </Modal>
    </>
  );
}

export function ExtraPayPage({ kind }: { kind: ExtraPayKind }) {
  const { data } = useHR();
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const text = TEXT[kind];
  const all = (data.extraPay ?? [])
    .filter((p) => p.kind === kind)
    .map((item) => ({ item, state: extraPaySummary(data, item).state }));
  const count = (state: string) => all.filter((p) => p.state === state).length;
  const items = all
    .filter(({ item, state }) => {
      const owner = data.employees.find((e) => e.id === item.employeeId);
      return (
        (!filter || state === filter) &&
        `${owner?.name} ${owner?.code ?? owner?.id} ${item.type} ${item.note}`
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      );
    })
    .map(({ item }) => item);

  return (
    <>
      <PageHeading title={text.title} description={text.description}>
        <Button variant="outline" onClick={() => setFilter("Pending")}>
          <Clock3 size={16} />
          Pending ({count("Pending")})
        </Button>
        <Button onClick={() => setAdding(true)}>
          <Plus size={16} />
          {text.add}
        </Button>
      </PageHeading>
      <Panel
        title={`${filter || "All"} ${text.many}`}
        description={text.list}
      >
        <div className="table-toolbar">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={`Search ${text.many}…`}
          />
          <FilterSelect
            label="Status"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "", label: `All (${all.length})` },
              ...EXTRA_PAY_STATES[kind].map((state) => ({
                value: state,
                label: `${state} (${count(state)})`,
              })),
            ]}
          />
        </div>
        <ExtraPayList
          kind={kind}
          items={items}
          empty={{
            title: `No ${filter ? `${filter.toLowerCase()} ` : ""}${text.many}`,
            description: search
              ? "Try a different search."
              : "New entries wait as pending until they are approved.",
          }}
        />
      </Panel>
      <Modal
        open={adding}
        onOpenChange={setAdding}
        title={text.add}
        description={text.addNote}
      >
        <ExtraPayForm
          kind={kind}
          close={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setSearch("");
            setFilter("");
          }}
        />
      </Modal>
    </>
  );
}

/** An employee's own reimbursements or advances, in My Pay. */
export function MyExtraPay({
  kind,
  employee,
}: {
  kind: "reimbursement" | "advance";
  employee: Employee;
}) {
  const { data } = useHR();
  const [adding, setAdding] = useState(false);
  const text = TEXT[kind];
  const claim = kind === "reimbursement";
  return (
    <Panel
      title={`My ${text.many}`}
      description={
        claim
          ? "Approved claims are added to your salary."
          : "Taken back from your salary each month, without interest."
      }
      action={
        claim && (
          <Button onClick={() => setAdding(true)}>
            <Plus size={16} />
            New claim
          </Button>
        )
      }
    >
      <ExtraPayList
        mine
        kind={kind}
        items={(data.extraPay ?? []).filter(
          (p) => p.kind === kind && p.employeeId === employee.id,
        )}
        empty={{ title: `No ${text.many}`, description: text.emptyMine }}
      />
      <Modal
        open={adding}
        onOpenChange={setAdding}
        title="New claim"
        description="HR reviews the claim and its bill before it is paid."
      >
        <ExtraPayForm
          kind={kind}
          ownerId={employee.id}
          close={() => setAdding(false)}
          onSaved={() => setAdding(false)}
        />
      </Modal>
    </Panel>
  );
}

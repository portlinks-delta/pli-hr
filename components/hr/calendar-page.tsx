"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Plus,
  CalendarDays,
  Pencil,
  Trash2,
  MapPin,
  Umbrella,
  Wallet,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { useHR } from "./provider";
import {
  PageHeading,
  Panel,
  Modal,
  Field,
  DatePicker,
  FilterSelect,
  Status,
  Empty,
} from "./shared";
import {
  asDate,
  dateKey,
  daysBetween,
  monthLabel,
  prettyDate,
  today,
  payday,
  type CompanyEvent,
} from "@/lib/hr";

export function EventForm({
  event,
  date,
  close,
  category,
}: {
  event?: CompanyEvent;
  date: string;
  close: () => void;
  category?: CompanyEvent["category"];
}) {
  const { update } = useHR();
  const [form, setForm] = useState<CompanyEvent>(
    event ?? {
      id: crypto.randomUUID(),
      title: "",
      description: "",
      date,
      category: category ?? "Company",
    },
  );
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return;
    if (
      !update((d) => ({
        ...d,
        events: event
          ? d.events.map((item) =>
              item.id === event.id
                ? { ...form, title: form.title.trim() }
                : item,
            )
          : [...d.events, { ...form, title: form.title.trim() }],
      }))
    )
      return;
    toast.success(event ? "Event updated." : "Event added.");
    close();
  }
  return (
    <form onSubmit={submit} className="form-stack">
      <Field label="Event title">
        <Input
          aria-label="Event title"
          required
          maxLength={120}
          placeholder="Enter an event title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
      </Field>
      <div className="form-grid">
        <Field label="Event date">
          <DatePicker
            label="Event date"
            value={form.date}
            onChange={(date) => setForm({ ...form, date })}
          />
        </Field>
        {!category && (
          <Field label="Category">
            <FilterSelect
              label="Event category"
              value={form.category}
              onChange={(category) =>
                setForm({
                  ...form,
                  category: category as CompanyEvent["category"],
                })
              }
              options={["Company", "Holiday"]}
            />
          </Field>
        )}
      </div>
      <Field label="Description">
        <Textarea
          aria-label="Event description"
          placeholder="Enter event details"
          maxLength={1000}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </Field>
      <p className="muted text-sm">
        Events are all-day dates in India Standard Time.
      </p>
      <div className="form-actions">
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button type="submit">{event ? "Save event" : "Create event"}</Button>
      </div>
    </form>
  );
}
export function CalendarPage() {
  const { data, update } = useHR();
  const [date, setDate] = useState(today());
  const [month, setMonth] = useState(asDate(today()));
  const [filter, setFilter] = useState("All events");
  const [edit, setEdit] = useState<CompanyEvent | "new" | null>(null);
  const [remove, setRemove] = useState<CompanyEvent | null>(null);
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("date");
    if (
      value &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !isNaN(asDate(value).getTime())
    ) {
      setDate(value);
      setMonth(asDate(value));
    }
  }, []);
  const entries: {
    id: string;
    title: string;
    date: string;
    category: string;
    description: string;
    event?: CompanyEvent;
    href?: string;
  }[] = [
    ...data.events.map((e) => ({ ...e, event: e })),
    ...data.leaves
      .filter((l) => l.status === "Approved")
      .flatMap((l) =>
        Array.from({ length: daysBetween(l.start, l.end) }, (_, i) => {
          const d = asDate(l.start);
          d.setDate(d.getDate() + i);
          return {
            id: `${l.id}-${i}`,
            title: `${data.employees.find((e) => e.id === l.employeeId)?.name ?? "Employee"} · ${l.type} leave`,
            date: dateKey(d),
            category: "Leave",
            description: l.reason,
            href: "/attendance?tab=leave",
          };
        }),
      ),
    ...data.payrolls.map((p) => ({
      id: p.id,
      title: `${monthLabel(p.month)} payroll`,
      date: p.payDate ?? payday(data, p.month),
      category: "Payroll",
      description: `${p.status} · ${p.rows.length} employees`,
      href: "/payroll",
    })),
  ]
    .filter((e) => filter === "All events" || e.category === filter)
    .sort((a, b) => a.date.localeCompare(b.date));
  const agenda = entries.filter((e) => e.date === date);
  const monthEntries = entries.filter((e) =>
    e.date.startsWith(dateKey(month).slice(0, 7)),
  );
  function changeMonth(delta: number) {
    setMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1));
  }
  const eventRow = (e: (typeof entries)[number], showDate = false) => (
    <div
      key={e.id}
      className={`agenda-event agenda-${e.category.toLowerCase().replace(" ", "-")}`}
    >
      <div className="agenda-icon">
        {e.category === "Leave" ? (
          <Umbrella size={19} />
        ) : e.category === "Payroll" ? (
          <Wallet size={19} />
        ) : (
          <CalendarDays size={19} />
        )}
      </div>
      <div className="agenda-details">
        <div>
          <strong>{e.title}</strong>
          <Status value={e.category} />
        </div>
        <p>
          {showDate ? `${prettyDate(e.date)} · ` : ""}All day ·{" "}
          {e.description || "No description."}
        </p>
        {e.href && (
          <Link className="text-link" href={e.href}>
            View {e.category === "Payroll" ? "payroll" : "request"}
          </Link>
        )}
      </div>
      {e.event && (
        <div className="row-actions">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Edit ${e.title}`}
            onClick={() => setEdit(e.event!)}
          >
            <Pencil size={15} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Delete ${e.title}`}
            onClick={() => setRemove(e.event!)}
          >
            <Trash2 size={15} />
          </Button>
        </div>
      )}
    </div>
  );
  return (
    <>
      <PageHeading
        title="Calendar"
        description="View company events, approved leave, and payroll dates."
      >
        <Button onClick={() => setEdit("new")}>
          <Plus size={16} />
          Create event
        </Button>
      </PageHeading>
      <div className="calendar-layout">
        <Panel className="calendar-panel">
          <div className="calendar-toolbar">
            <div>
              <Button
                variant="outline"
                size="icon"
                aria-label="Previous month"
                onClick={() => changeMonth(-1)}
              >
                <ChevronLeft size={16} />
              </Button>
              <h2>{monthLabel(dateKey(month).slice(0, 7))}</h2>
              <Button
                variant="outline"
                size="icon"
                aria-label="Next month"
                onClick={() => changeMonth(1)}
              >
                <ChevronRight size={16} />
              </Button>
            </div>
            <Button
              variant="outline"
              onClick={() => {
                setDate(today());
                setMonth(asDate(today()));
              }}
            >
              Today
            </Button>
          </div>
          <Calendar
            mode="single"
            selected={asDate(date)}
            onSelect={(d) => d && setDate(dateKey(d))}
            month={month}
            onMonthChange={setMonth}
            className="full-calendar"
            modifiers={{ event: entries.map((e) => asDate(e.date)) }}
            modifiersClassNames={{ event: "calendar-has-event" }}
          />
          <div className="calendar-key">
            <span>
              <i className="key-company" />
              Company events
            </span>
            <span>
              <i className="key-leave" />
              Time off
            </span>
            <span>
              <i className="key-payroll" />
              Payroll
            </span>
            <span>
              <i className="key-holiday" />
              Holidays
            </span>
          </div>
        </Panel>
        <Panel
          title="Selected date"
          description={prettyDate(date, {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        >
          <div className="agenda-filter">
            <FilterSelect
              label="Calendar event filter"
              value={filter}
              onChange={setFilter}
              options={["All events", "Company", "Holiday", "Leave", "Payroll"]}
            />
          </div>
          <div className="agenda-list">
            {agenda.length ? (
              agenda.map((e) => eventRow(e))
            ) : (
              <Empty
                title="No events"
                description="There are no events on this date."
              />
            )}
          </div>
          <div className="agenda-footer">
            <MapPin size={15} />
            All dates shown in Asia/Kolkata
          </div>
        </Panel>
      </div>
      <Panel
        title="Events this month"
        description={`${monthEntries.length} calendar entries in ${monthLabel(dateKey(month).slice(0, 7))}`}
      >
        <div className="monthly-events">
          {monthEntries.length ? (
            monthEntries.map((e) => eventRow(e, true))
          ) : (
            <Empty
              title="No events this month"
              description="Add your first company event for this month."
            />
          )}
        </div>
      </Panel>
      <Modal
        open={edit !== null}
        onOpenChange={(v) => {
          if (!v) setEdit(null);
        }}
        title={edit === "new" ? "Add event" : "Edit event"}
        description="Add or update a company event or holiday."
      >
        {edit && (
          <EventForm
            key={typeof edit === "string" ? edit : edit.id}
            event={edit === "new" ? undefined : edit}
            date={date}
            close={() => setEdit(null)}
          />
        )}
      </Modal>
      <Modal
        open={remove !== null}
        onOpenChange={(v) => {
          if (!v) setRemove(null);
        }}
        title="Delete this event?"
        description="This company event will be removed from your calendar."
      >
        <p className="font-medium">{remove?.title}</p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(null)}>
            Keep event
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (
                !update((d) => ({
                  ...d,
                  events: d.events.filter((e) => e.id !== remove?.id),
                }))
              )
                return;
              setRemove(null);
              toast.success("Event removed.");
            }}
          >
            Delete event
          </Button>
        </div>
      </Modal>
    </>
  );
}

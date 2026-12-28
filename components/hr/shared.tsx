"use client";

import {
  createContext,
  useContext,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type ReactNode,
} from "react";
import type { DropdownProps } from "react-day-picker";
import { useRouter } from "next/navigation";
import {
  Search,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  asDate,
  dateKey,
  monthLabel,
  prettyDate,
  today,
  validMonth,
} from "@/lib/hr";

/** Tabs a wrapper page supplies; PageHeading shows them under its title. */
const PageTabsContext = createContext<ReactNode>(null);
export function WithPageTabs({
  tabs,
  children,
}: {
  tabs: ReactNode;
  children: ReactNode;
}) {
  return (
    <PageTabsContext.Provider value={tabs}>{children}</PageTabsContext.Provider>
  );
}
export function PageHeading({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  const tabs = useContext(PageTabsContext);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{title}</h1>
          <p className="muted">{description}</p>
        </div>
        <div className="heading-actions">{children}</div>
      </div>
      {tabs}
    </>
  );
}
export type TabOption = { key: string; label: string };
export function PageTabs({
  tabs,
  value,
  label,
  href,
  onChange,
  variant = "main",
}: {
  tabs: TabOption[];
  value: string;
  label: string;
  /** Where each tab goes, for tabs kept in the address. */
  href?: (key: string) => string;
  /** Used instead of `href` for tabs that save a setting. */
  onChange?: (key: string) => void;
  variant?: "main" | "pill";
}) {
  const router = useRouter();
  return (
    <Tabs
      value={value}
      onValueChange={(key) =>
        href
          ? router.push(href(String(key)), { scroll: false })
          : onChange?.(String(key))
      }
    >
      <TabsList
        aria-label={label}
        className={
          variant === "pill" ? "page-tabs pill" : "page-tabs settings-tabs"
        }
      >
        {tabs.map((t) => (
          <TabsTrigger key={t.key} value={t.key}>
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
/** A shadcn button without the standard size, for controls with their own class. */
export function PlainButton({
  className = "",
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      variant="ghost"
      data-slot="plain-button"
      className={`h-auto border-0 p-0 hover:bg-transparent aria-expanded:bg-transparent disabled:pointer-events-auto disabled:opacity-100 dark:hover:bg-transparent ${className}`}
      {...props}
    />
  );
}
/** A shadcn button that opens the file chooser. */
export function FileButton({
  label,
  accept,
  onFile,
  onFiles,
  className,
  children,
}: {
  label: string;
  accept: string;
  onFile?: (file: File) => void;
  /** Lets the user choose several files at once. */
  onFiles?: (files: File[]) => void;
  className?: string;
  children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={className}
        onClick={() => input.current?.click()}
      >
        {children}
      </Button>
      <Input
        ref={input}
        type="file"
        className="hidden"
        aria-label={label}
        accept={accept}
        multiple={!!onFiles}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) {
            onFiles?.(files);
            onFile?.(files[0]);
          }
        }}
      />
    </>
  );
}
export function Status({ value }: { value: string }) {
  const tone = ["Active", "Present", "Approved", "Finalized", "Enabled", "Verified", "Connected"].includes(value)
    ? "green"
    : ["Pending", "Draft", "Personal", "In progress"].includes(value)
      ? "amber"
      : ["Absent", "Rejected", "Archived", "Cancelled", "Inactive", "Withdrawn", "Offline"].includes(
            value,
          )
        ? "rose"
        : "purple";
  return (
    <Badge variant="secondary" className={`status-badge ${tone}`}>
      {value}
    </Badge>
  );
}
export function Person({
  name,
  subtitle,
  index = 0,
}: {
  name: string;
  subtitle?: string;
  index?: number;
}) {
  return (
    <div className="person">
      <span className={`person-avatar avatar-${index % 5}`}>
        {name
          .split(" ")
          .map((n) => n[0])
          .slice(0, 2)
          .join("")}
      </span>
      <div>
        <span className="person-name">{name}</span>
        {subtitle && <span className="person-subtitle">{subtitle}</span>}
      </div>
    </div>
  );
}
export function Panel({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <div className="panel-heading">
          <div>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`form-field ${className}`}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}
export function SearchInput({
  value,
  onChange,
  placeholder = "Search employees…",
}: {
  value: string;
  onChange: (s: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="search-input">
      <Search size={16} />
      <Input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
export function FilterSelect({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: (string | { value: string; label: string; disabled?: boolean })[];
  disabled?: boolean;
}) {
  const items = options.map((o) =>
    typeof o === "string" ? { value: o, label: o, disabled: false } : o,
  );
  return (
    <Select
      items={items}
      value={value}
      disabled={disabled}
      onValueChange={(v) => onChange(String(v ?? ""))}
    >
      <SelectTrigger aria-label={label} className="filter-select">
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        className="max-h-[min(20rem,var(--available-height))] w-auto max-w-(--available-width) min-w-(--anchor-width)"
      >
        <SelectGroup>
          {items.map((o) => (
            <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
/** A dropdown you can type in to search. */
export function SearchSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
}) {
  return (
    <Combobox
      items={options}
      value={options.find((o) => o.value === value) ?? null}
      onValueChange={(o) => onChange(o?.value ?? "")}
    >
      <ComboboxInput
        aria-label={label}
        placeholder={placeholder}
        className="w-full"
      />
      <ComboboxContent>
        <ComboboxEmpty>No matches found.</ComboboxEmpty>
        <ComboboxList>
          {(o: { value: string; label: string }) => (
            <ComboboxItem key={o.value} value={o}>
              {o.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
/** Month and year choices inside the calendar, in place of the browser's own. */
function CalendarDropdown({
  options = [],
  value,
  onChange,
  "aria-label": label = "",
}: DropdownProps) {
  return (
    <FilterSelect
      label={label}
      value={String(value)}
      onChange={(v) =>
        onChange?.({ target: { value: v } } as ChangeEvent<HTMLSelectElement>)
      }
      options={options.map((o) => ({
        value: String(o.value),
        label: o.label,
        disabled: o.disabled,
      }))}
    />
  );
}
export function DatePicker({
  value,
  onChange,
  label = "Choose date",
  clearable = false,
  disabled,
}: {
  value: string;
  onChange: (date: string) => void;
  label?: string;
  clearable?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const year = asDate(today()).getFullYear();
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            aria-label={label}
            disabled={disabled}
            className="date-picker"
          />
        }
      >
        <CalendarDays size={16} />
        {value ? prettyDate(value) : "Choose date"}
        <ChevronDown size={14} />
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          captionLayout="dropdown"
          startMonth={new Date(year - 100, 0)}
          endMonth={new Date(year + 10, 11)}
          components={{ Dropdown: CalendarDropdown }}
          selected={value ? asDate(value) : undefined}
          defaultMonth={value ? asDate(value) : undefined}
          onSelect={(d) => {
            if (d) {
              onChange(dateKey(d));
              setOpen(false);
            }
          }}
        />
        {clearable && value && (
          <Button
            variant="ghost"
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
          >
            Clear date
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
/** Chooses a month as YYYY-MM. */
export function MonthPicker({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (month: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = validMonth(value) ? value : today().slice(0, 7);
  const [year, setYear] = useState(Number(selected.slice(0, 4)));
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setYear(Number(selected.slice(0, 4)));
        setOpen(next);
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            aria-label={`${label}: ${monthLabel(selected)}`}
            className="date-picker month-picker"
          />
        }
      >
        <CalendarDays size={16} />
        {monthLabel(selected)}
        <ChevronDown size={14} />
      </PopoverTrigger>
      <PopoverContent className="w-64" align="start">
        <div className="flex items-center justify-between">
          <Button
            size="icon"
            variant="ghost"
            aria-label="Previous year"
            onClick={() => setYear(year - 1)}
          >
            <ChevronLeft />
          </Button>
          <strong className="text-sm font-medium" aria-live="polite">
            {year}
          </strong>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Next year"
            onClick={() => setYear(year + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {Array.from({ length: 12 }, (_, i) => {
            const month = `${year}-${String(i + 1).padStart(2, "0")}`;
            return (
              <Button
                key={month}
                variant={month === selected ? "default" : "ghost"}
                aria-label={monthLabel(month)}
                aria-pressed={month === selected}
                onClick={() => {
                  onChange(month);
                  setOpen(false);
                }}
              >
                {prettyDate(`${month}-01`, { month: "short" })}
              </Button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={
          wide
            ? "sm:max-w-3xl max-h-[90vh] overflow-y-auto"
            : "sm:max-w-xl max-h-[90vh] overflow-y-auto"
        }
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
export function Empty({
  title = "Nothing here yet",
  description = "Try adjusting your filters or add a new record.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="empty-state">
      <Inbox size={30} />
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}
export function Metric({
  label,
  value,
  detail,
  icon,
  tone = "purple",
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: ReactNode;
  tone?: string;
}) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span>{label}</span>
        <span className={`metric-icon ${tone}`}>{icon}</span>
      </div>
      <strong>{value}</strong>
      <p>{detail}</p>
    </div>
  );
}

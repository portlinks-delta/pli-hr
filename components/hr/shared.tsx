"use client";

import { useState, type ReactNode } from "react";
import { Search, CalendarDays, ChevronDown, Inbox } from "lucide-react";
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
import { dateKey, asDate, prettyDate } from "@/lib/hr";

export function PageHeading({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      <div className="heading-actions">{children}</div>
    </div>
  );
}
export function Status({ value }: { value: string }) {
  const tone = ["Active", "Present", "Approved", "Finalized"].includes(value)
    ? "green"
    : ["Pending", "Draft", "Personal"].includes(value)
      ? "amber"
      : ["Absent", "Rejected", "Archived", "Cancelled", "Inactive"].includes(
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
  return (
    <div className="native-select">
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((option) => {
          const v = typeof option === "string" ? option : option.value;
          return (
            <option
              key={v}
              value={v}
              disabled={typeof option !== "string" && option.disabled}
            >
              {typeof option === "string" ? option : option.label}
            </option>
          );
        })}
      </select>
      <ChevronDown size={14} />
    </div>
  );
}
export function DatePicker({
  value,
  onChange,
  label = "Choose date",
}: {
  value: string;
  onChange: (date: string) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            aria-label={label}
            className="date-picker"
          />
        }
      >
        <CalendarDays size={16} />
        {value ? prettyDate(value) : label}
        <ChevronDown size={14} />
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value ? asDate(value) : undefined}
          defaultMonth={value ? asDate(value) : undefined}
          onSelect={(d) => {
            if (d) {
              onChange(dateKey(d));
              setOpen(false);
            }
          }}
        />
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

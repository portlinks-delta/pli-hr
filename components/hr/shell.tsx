"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useTheme } from "next-themes";
import {
  BadgeCheck,
  Bell,
  ReceiptIndianRupee,
  CalendarClock,
  ChevronDown,
  Menu,
  X,
  Search,
  Umbrella,
  Sun,
  Moon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { useHR } from "./provider";
import { Modal, Person, PlainButton } from "./shared";

import { pendingRequests, prettyDate, workflowLabel } from "@/lib/hr";
import { NAV, SETTINGS_NAV, findNav, navPages } from "@/lib/navigation";

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { data } = useHR();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const [mobile, setMobile] = useState(false);
  const [payrollOpen, setPayrollOpen] = useState(true);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const pending = data.leaves.filter((l) => l.status === "Pending");
  const corrections = pendingRequests(data);
  const claims = (data.extraPay ?? []).filter(
    (p) => p.kind === "reimbursement" && p.status === "Pending",
  );
  const waiting = pending.length + corrections.length;
  const approvals = (data.approvals ?? []).filter((r) => r.state === "Pending");
  const current = findNav(path);
  const crumbs = current
    ? [current.parent?.label, current.item.label].filter(Boolean)
    : ["Page not found"];
  const close = () => setMobile(false);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <aside className={`sidebar ${mobile ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand">
          <Link href="/" className="brand" aria-label="PLI dashboard">
            <span className="brand-symbol">P</span>
            <span>
              PLI<small>HR & Payroll</small>
            </span>
          </Link>
          <PlainButton
            className="mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          >
            <X className="size-5" />
          </PlainButton>
        </div>
        <nav aria-label="Main navigation">
          {NAV.map((group, gi) => (
            <div className="nav-section" key={group.label ?? gi}>
              {group.label && <p className="nav-label">{group.label}</p>}
              {group.items.map((item) => {
                if (!item.children) {
                  const active = path === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={close}
                      aria-current={active ? "page" : undefined}
                      className={`nav-link ${active ? "active" : ""}`}
                    >
                      <item.icon size={19} />
                      <span>{item.label}</span>
                      {item.href === "/attendance" && waiting > 0 && (
                        <span className="nav-count">{waiting}</span>
                      )}
                      {item.href === "/approvals" && approvals.length > 0 && (
                        <span className="nav-count">{approvals.length}</span>
                      )}
                    </Link>
                  );
                }
                const groupActive = item.children.some((c) => c.href === path);
                return (
                  <div className="nav-group" key={item.label}>
                    <PlainButton
                      aria-label={item.label}
                      aria-expanded={payrollOpen}
                      aria-controls="payroll-submenu"
                      onClick={() => setPayrollOpen((open) => !open)}
                      className={`nav-link nav-group-toggle ${
                        groupActive
                          ? payrollOpen
                            ? "has-active"
                            : "active"
                          : ""
                      }`}
                    >
                      <item.icon className="size-[19px]" />
                      <span>{item.label}</span>
                      <ChevronDown
                        size={16}
                        className={`nav-chevron ${payrollOpen ? "open" : ""}`}
                      />
                    </PlainButton>
                    {payrollOpen && (
                      <div id="payroll-submenu" className="nav-submenu">
                        {item.children.map((child) => (
                          <Link
                            href={child.href}
                            key={child.href}
                            onClick={close}
                            aria-current={
                              path === child.href ? "page" : undefined
                            }
                            className={`nav-link nav-sublink ${
                              path === child.href ? "active" : ""
                            }`}
                          >
                            <child.icon size={17} />
                            <span>{child.label}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Link
            href={SETTINGS_NAV.href}
            onClick={close}
            aria-current={path === SETTINGS_NAV.href ? "page" : undefined}
            className={`nav-link ${path === SETTINGS_NAV.href ? "active" : ""}`}
          >
            <SETTINGS_NAV.icon size={19} />
            <span>{SETTINGS_NAV.label}</span>
          </Link>
          <div className="sidebar-user">
            <span className="admin-avatar">HR</span>
            <div>
              <strong>HR Admin</strong>
              <small>PLI</small>
            </div>
          </div>
        </div>
      </aside>
      {mobile && (
        <PlainButton
          className="sidebar-overlay size-full rounded-none"
          aria-label="Close navigation overlay"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="app-main">
        <header className="topbar">
          <div className="topbar-breadcrumb">
            <Button
              className="mobile-menu"
              size="icon"
              variant="ghost"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </Button>
            <span className="breadcrumb-home">PLI</span>
            {crumbs.map((c) => (
              <span key={c} className="breadcrumb-part">
                <span className="breadcrumb-divider">/</span>
                <span>{c}</span>
              </span>
            ))}
          </div>
          <div className="topbar-tools">
            <PlainButton
              className="global-search"
              aria-label="Search employees and pages"
              onClick={() => setSearch(true)}
            >
              <Search className="size-[17px]" />
              <span>Search…</span>
            </PlainButton>
            <Button
              variant="ghost"
              size="icon"
              className="theme-toggle"
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              onClick={() => setTheme(dark ? "light" : "dark")}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </Button>
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Notifications"
                    className="notification-button"
                  />
                }
              >
                <Bell size={19} />
                {waiting + claims.length + approvals.length > 0 && <span />}
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80">
                <h3 className="font-semibold mb-3">Pending requests</h3>
                {pending.map((l) => (
                  <Link
                    key={l.id}
                    className="notification-item"
                    href="/attendance?tab=leave"
                  >
                    <span className="notification-icon">
                      <Umbrella size={16} />
                    </span>
                    <div>
                      <strong>
                        {
                          data.employees.find((e) => e.id === l.employeeId)
                            ?.name
                        }
                      </strong>
                      <p>{l.type} leave</p>
                    </div>
                  </Link>
                ))}
                {corrections.map((r) => (
                  <Link
                    key={r.id}
                    className="notification-item"
                    href="/attendance?tab=requests"
                  >
                    <span className="notification-icon">
                      <CalendarClock size={16} />
                    </span>
                    <div>
                      <strong>
                        {
                          data.employees.find((e) => e.id === r.employeeId)
                            ?.name
                        }
                      </strong>
                      <p>Attendance on {prettyDate(r.date)}</p>
                    </div>
                  </Link>
                ))}
                {claims.map((p) => (
                  <Link key={p.id} className="notification-item" href="/reimbursements">
                    <span className="notification-icon">
                      <ReceiptIndianRupee size={16} />
                    </span>
                    <div>
                      <strong>
                        {data.employees.find((e) => e.id === p.employeeId)?.name}
                      </strong>
                      <p>{p.type} reimbursement</p>
                    </div>
                  </Link>
                ))}
                {approvals.map((r) => (
                  <Link key={r.id} className="notification-item" href="/approvals">
                    <span className="notification-icon">
                      <BadgeCheck size={16} />
                    </span>
                    <div>
                      <strong>{r.initiatorName}</strong>
                      <p>{workflowLabel(r.kind)} approval</p>
                    </div>
                  </Link>
                ))}
                {!waiting && !claims.length && !approvals.length && <p className="muted">No pending requests.</p>}
              </PopoverContent>
            </Popover>
            <Popover>
              <PopoverTrigger
                render={
                  <PlainButton
                    className="topbar-profile"
                    aria-label="Account menu"
                  />
                }
              >
                <span className="admin-avatar">HR</span>
                <ChevronDown className="size-3.5" />
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60">
                <p className="font-semibold">HR Admin</p>
                <p className="muted text-sm mb-4">PLI · Demo account</p>
                <div className="profile-links">
                  <Link className="text-link" href="/company">
                    Company details
                  </Link>
                  <Link className="text-link" href="/settings">
                    Settings
                  </Link>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </header>
        <main id="main-content" className="page-content">
          {children}
        </main>
      </div>
      <Modal
        open={search}
        onOpenChange={setSearch}
        title="Search"
        description="Find an employee or open a page."
      >
        <Input
          aria-label="Search workspace"
          placeholder="Employee or page name…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
        <div className="search-results">
          {navPages()
            .filter((n) => n.label.toLowerCase().includes(query.toLowerCase()))
            .map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setSearch(false)}>
                <n.icon size={18} />
                <span>{n.label}</span>
              </Link>
            ))}
          {query &&
            data.employees
              .filter((e) => e.name.toLowerCase().includes(query.toLowerCase()))
              .slice(0, 5)
              .map((e, i) => (
                <Link
                  key={e.id}
                  href={`/people?search=${encodeURIComponent(e.name)}`}
                  onClick={() => setSearch(false)}
                >
                  <Person name={e.name} subtitle={e.role} index={i} />
                </Link>
              ))}
        </div>
      </Modal>
    </div>
  );
}

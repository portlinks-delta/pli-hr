"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  Users,
  Clock3,
  CalendarDays,
  Wallet,
  ReceiptText,
  ChartNoAxesCombined,
  Settings2,
  SlidersHorizontal,
  Bell,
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
import { Modal, Person } from "./shared";

const dashboardNav = {
  href: "/",
  label: "Dashboard",
  icon: LayoutDashboard,
};

const configurationNav = {
  href: "/configuration",
  label: "Configuration",
  icon: SlidersHorizontal,
};

const payrollNavigation = [
  { href: "/employees", label: "Employees", icon: Users },
  { href: "/attendance", label: "Attendance", icon: Clock3 },
  { href: "/leave", label: "Leave", icon: Umbrella },
  { href: "/payroll", label: "Payroll", icon: Wallet },
  { href: "/payslips", label: "Payslips", icon: ReceiptText },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/reports", label: "Reports", icon: ChartNoAxesCombined },
];

const navigation = [dashboardNav, ...payrollNavigation, configurationNav];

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
  const payrollActive = payrollNavigation.some((n) => n.href === path);
  const pageName =
    navigation.find((n) => n.href === path)?.label ??
    (path === "/settings" ? "Settings" : "Page not found");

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
          <button
            className="mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          >
            <X size={20} />
          </button>
        </div>
        <nav aria-label="Main navigation">
          <Link
            href={dashboardNav.href}
            onClick={() => setMobile(false)}
            aria-current={path === dashboardNav.href ? "page" : undefined}
            className={`nav-link ${path === dashboardNav.href ? "active" : ""}`}
          >
            <dashboardNav.icon size={19} />
            <span>{dashboardNav.label}</span>
          </Link>

          <div className="nav-group">
            <button
              type="button"
              aria-label="Payroll"
              aria-expanded={payrollOpen}
              aria-controls="payroll-submenu"
              onClick={() => setPayrollOpen((open) => !open)}
              className={`nav-link nav-group-toggle ${
                payrollActive ? (payrollOpen ? "has-active" : "active") : ""
              }`}
            >
              <Wallet size={19} />
              <span>Payroll</span>
              {!payrollOpen && pending.length > 0 && (
                <span className="nav-count">{pending.length}</span>
              )}
              <ChevronDown
                size={16}
                className={`nav-chevron ${payrollOpen ? "open" : ""}`}
              />
            </button>

            {payrollOpen && (
              <div id="payroll-submenu" className="nav-submenu">
                {payrollNavigation.map((item) => (
                  <Link
                    href={item.href}
                    key={item.href}
                    onClick={() => setMobile(false)}
                    aria-current={path === item.href ? "page" : undefined}
                    className={`nav-link nav-sublink ${
                      path === item.href ? "active" : ""
                    }`}
                  >
                    <item.icon size={17} />
                    <span>{item.label}</span>
                    {item.href === "/leave" && pending.length > 0 && (
                      <span className="nav-count">{pending.length}</span>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <Link
            href={configurationNav.href}
            onClick={() => setMobile(false)}
            aria-current={path === configurationNav.href ? "page" : undefined}
            className={`nav-link ${path === configurationNav.href ? "active" : ""}`}
          >
            <configurationNav.icon size={19} />
            <span>{configurationNav.label}</span>
          </Link>
        </nav>
        <div className="sidebar-bottom">
          <Link
            href="/settings"
            onClick={() => setMobile(false)}
            className={`nav-link ${path === "/settings" ? "active" : ""}`}
          >
            <Settings2 size={19} />
            Settings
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
        <button
          className="sidebar-overlay"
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
            <span className="breadcrumb-divider">/</span>
            <span>{pageName}</span>
          </div>
          <div className="topbar-tools">
            <button
              className="global-search"
              aria-label="Search employees and pages"
              onClick={() => setSearch(true)}
            >
              <Search size={17} />
              <span>Search…</span>
            </button>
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
                {pending.length > 0 && <span />}
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80">
                <h3 className="font-semibold mb-3">Pending leave requests</h3>
                {pending.length ? (
                  pending.map((l) => (
                    <Link
                      key={l.id}
                      className="notification-item"
                      href="/leave"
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
                  ))
                ) : (
                  <p className="muted">No pending requests.</p>
                )}
              </PopoverContent>
            </Popover>
            <Popover>
              <PopoverTrigger
                render={
                  <button
                    className="topbar-profile"
                    aria-label="Account menu"
                  />
                }
              >
                <span className="admin-avatar">HR</span>
                <ChevronDown size={14} />
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60">
                <p className="font-semibold">HR Admin</p>
                <p className="muted text-sm mb-4">PLI · Demo account</p>
                <Link className="text-link" href="/settings">
                  Settings
                </Link>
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
          {navigation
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
                  href={`/employees?search=${encodeURIComponent(e.name)}`}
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

import {
  BadgeCheck,
  Building2,
  CalendarCheck,
  ChartNoAxesCombined,
  Clock3,
  FileText,
  FolderOpen,
  HandCoins,
  Banknote,
  BanknoteArrowDown,
  Gift,
  ReceiptIndianRupee,
  LayoutDashboard,
  ReceiptText,
  Settings2,
  Users,
  Wallet,
  WalletCards,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  children?: NavItem[];
};
export type NavGroup = { label?: string; items: NavItem[] };

/** Sidebar structure: grouped by who uses a page (self-service vs. HR admin). */
export const NAV: NavGroup[] = [
  { items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard }] },
  {
    label: "My space",
    items: [
      { href: "/my-pay", label: "My Pay", icon: WalletCards },
      { href: "/my-attendance", label: "My Attendance", icon: CalendarCheck },
      { href: "/my-documents", label: "My Documents", icon: FolderOpen },
    ],
  },
  {
    label: "Admin",
    items: [
      { href: "/people", label: "People", icon: Users },
      { href: "/documents", label: "Documents", icon: FileText },
      { href: "/attendance", label: "Attendance", icon: Clock3 },
      {
        href: "/payroll",
        label: "Pay Employees",
        icon: Banknote,
        children: [
          { href: "/payroll", label: "Run Payroll", icon: Wallet },
          { href: "/loans", label: "Loans", icon: HandCoins },
          { href: "/advance-salary", label: "Advance Salary", icon: BanknoteArrowDown },
          { href: "/reimbursements", label: "Reimbursements", icon: ReceiptIndianRupee },
          { href: "/one-time-payment", label: "One-time Payment", icon: Gift },
          { href: "/payslips", label: "Payslips", icon: ReceiptText },
        ],
      },
      { href: "/approvals", label: "Approvals", icon: BadgeCheck },
      { href: "/reports", label: "Reports", icon: ChartNoAxesCombined },
      { href: "/company", label: "Company", icon: Building2 },
    ],
  },
];

export const SETTINGS_NAV: NavItem = {
  href: "/settings",
  label: "Settings",
  icon: Settings2,
};

/** Every page a user can open, for search. */
export function navPages(): NavItem[] {
  return [
    ...NAV.flatMap((g) => g.items.flatMap((i) => i.children ?? [i])),
    SETTINGS_NAV,
  ];
}

/** Finds the page for a path, with its parent menu when it is nested. */
export function findNav(
  path: string,
): { parent?: NavItem; item: NavItem } | undefined {
  if (path === SETTINGS_NAV.href) return { item: SETTINGS_NAV };
  for (const group of NAV)
    for (const item of group.items) {
      const child = item.children?.find((c) => c.href === path);
      if (child) return { parent: item, item: child };
      if (!item.children && item.href === path) return { item };
    }
  return undefined;
}

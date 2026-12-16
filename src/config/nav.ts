import {
  ArrowLeftRight,
  BarChart3,
  Building2,
  Bell,
  Calculator,
  ClipboardList,
  FileText,
  GitCompare,
  History,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: "Demo";
  adminOnly?: boolean;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
  adminOnly?: boolean;
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: "Overview",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "Analytics", href: "/analytics", icon: BarChart3 },
    ],
  },
  {
    title: "Cash Flow",
    items: [
      { label: "Transactions", href: "/transactions", icon: ArrowLeftRight },
      { label: "Import Statements", href: "/import", icon: Upload },
      { label: "Import History", href: "/import/history", icon: History },
      {
        label: "Bank Connect",
        href: "/bank-connect",
        icon: Building2,
        badge: "Demo",
      },
    ],
  },
  {
    title: "Loans & Planning",
    items: [
      { label: "Loan Eligibility", href: "/eligibility", icon: Sparkles },
      { label: "EMI Calculator", href: "/emi-calculator", icon: Calculator },
      { label: "Loan Comparison", href: "/loan-comparison", icon: GitCompare },
      { label: "Applications", href: "/applications", icon: ClipboardList },
      { label: "Documents", href: "/documents", icon: FileText },
    ],
  },
  {
    title: "Account",
    items: [
      { label: "Notifications", href: "/notifications", icon: Bell },
      { label: "Profile", href: "/profile", icon: User },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
  {
    title: "Administration",
    adminOnly: true,
    items: [
      {
        label: "Admin Review",
        href: "/admin",
        icon: ShieldCheck,
        adminOnly: true,
      },
    ],
  },
];

export const ROUTE_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  transactions: "Transactions",
  import: "Import Statements",
  history: "Import History",
  analytics: "Financial Analytics",
  eligibility: "Loan Eligibility",
  "emi-calculator": "EMI Calculator",
  "loan-comparison": "Loan Comparison",
  applications: "Loan Applications",
  documents: "Documents",
  profile: "Profile",
  settings: "Settings",
  notifications: "Notifications",
  "bank-connect": "Bank Connect (Demo)",
  admin: "Admin Review",
};


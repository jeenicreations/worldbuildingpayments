"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Scale,
  Table2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { SessionUser } from "@/lib/types";
import { BrandMark } from "./BrandMark";

interface DashboardShellProps {
  user: SessionUser;
  pendingAdjustmentsCount: number;
  children: React.ReactNode;
}

export function DashboardShell({
  user,
  pendingAdjustmentsCount,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const isAdmin = user.role === "admin";

  const navItems = isAdmin
    ? [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
        { href: "/dashboard/payments/new", label: "Record Payment", icon: PlusCircle },
        { href: "/dashboard/payments", label: "Payment Table", icon: Table2 },
        {
          href: "/dashboard/adjustments",
          label: "Adjustments",
          icon: Scale,
          badge: pendingAdjustmentsCount > 0 ? pendingAdjustmentsCount : undefined,
        },
        { href: "/dashboard/employees", label: "Employees", icon: Users },
        { href: "/dashboard/reports", label: "Reports & Exports", icon: BarChart3 },
        {
          href: "/dashboard/settings",
          label: "Google Sheets & Backup",
          icon: FileSpreadsheet,
        },
      ]
    : [
        { href: "/dashboard", label: "My Dashboard", icon: LayoutDashboard },
        { href: "/dashboard/payments/new", label: "Record Payment", icon: PlusCircle },
        { href: "/dashboard/payments", label: "My Payment Table", icon: Table2 },
        { href: "/dashboard/adjustments", label: "Plus / Minus", icon: Scale },
        { href: "/dashboard/my-summary", label: "My Payment Summary", icon: UserCheck },
      ];

  async function handleLogout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function isActive(href: string) {
    if (href === "/dashboard") return pathname === "/dashboard";
    if (href === "/dashboard/payments" && pathname === "/dashboard/payments/new") {
      return false;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="border-b border-[#FCE4EC] px-5 py-5">
        <BrandMark compact />
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-[#E91E63] text-white shadow-sm"
                  : "text-[#2D2D34] hover:bg-[#FFF5F8] hover:text-[#E91E63]"
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    active
                      ? "bg-white text-[#E91E63]"
                      : "bg-[#FCE4EC] text-[#E91E63]"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-[#FCE4EC] p-4">
        <div className="mb-3 rounded-xl bg-[#FFF5F8] p-3">
          <div className="truncate text-sm font-semibold text-[#2D2D34]">
            {user.name}
          </div>
          <div className="truncate text-xs text-[#5F6368]">{user.email}</div>
          <div className="mt-2 flex items-center gap-2">
            <span className="rounded-full bg-[#FCE4EC] px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#E91E63]">
              {user.role}
            </span>
            {user.employeeCode && (
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#5F6368]">
                {user.employeeCode}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#FCE4EC] bg-white px-3 py-2 text-sm font-medium text-[#2D2D34] transition hover:border-[#E91E63] hover:bg-[#FFF5F8] hover:text-[#E91E63] disabled:opacity-60"
        >
          <LogOut className="h-4 w-4" />
          {loggingOut ? "Signing out..." : "Logout"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#FFF5F8]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#FCE4EC] bg-white lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-[#FCE4EC] bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 rounded-lg p-1.5 text-[#5F6368] hover:bg-[#FFF5F8] hover:text-[#E91E63]"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#FCE4EC] bg-white px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-xl border border-[#FCE4EC] p-2 text-[#2D2D34] hover:bg-[#FFF5F8] hover:text-[#E91E63] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <div className="text-sm font-bold text-[#2D2D34] sm:text-base">
                WORLD BUILDING STAFF
              </div>
              <div className="hidden text-xs text-[#5F6368] sm:block">
                {isAdmin
                  ? "Admin Control Portal — All Company Collections"
                  : "Employee Payment Portal"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/payments/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#E91E63] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#D81B60] sm:text-sm"
            >
              <PlusCircle className="h-4 w-4" />
              <span>New Payment</span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

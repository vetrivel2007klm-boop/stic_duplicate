"use client";

import { useState, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import { clearClientSessionCache } from "@/lib/api";
import {
  Users,
  UserCheck,
  ClipboardCheck,
  LogOut,
  ChevronRight,
  Menu,
  X,
  FolderOpen,
  Briefcase,
  User,
  Utensils,
  LayoutDashboard,
  CalendarCheck,
  ScanLine,
  BarChart3,
  UserCog,
} from "lucide-react";

const serverSession = JSON.stringify({ role: "ADMIN", userName: "" });

function subscribeToSession(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getSessionSnapshot() {
  return JSON.stringify({
    role: localStorage.getItem("role") || "ADMIN",
    userName: localStorage.getItem("studentName") || "",
  });
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { dispatch } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const session = JSON.parse(
    useSyncExternalStore(subscribeToSession, getSessionSnapshot, () => serverSession)
  ) as { role: string; userName: string };
  const { role, userName } = session;

  const adminNavItems = [
    { href: "/attendance", label: "Attendance", icon: ClipboardCheck },
    { href: "/mentors", label: "Mentors", icon: UserCheck },
    { href: "/students", label: "Students", icon: Users },
    { href: "/projects", label: "Projects", icon: FolderOpen },
    { href: "/internships", label: "Internships", icon: Briefcase },
  ];

  const mentorNavItems = [
    { href: "/students", label: "Students", icon: Users },
  ];

  // Night-stay food tokens: staff see all of it, the shared counter login only the scanner.
  const foodNavItems = [
    { href: "/food/dashboard", label: "Food Dashboard", icon: LayoutDashboard },
    { href: "/food/daily-list", label: "Daily Food List", icon: CalendarCheck },
    { href: "/food/scan", label: "Scan & Token", icon: ScanLine },
    { href: "/food/members", label: "Members", icon: UserCog },
    { href: "/food/reports", label: "Food Reports", icon: BarChart3 },
  ];

  const counterNavItems = foodNavItems.filter((item) => item.href === "/food/scan");

  const navItems =
    role === "MENTOR" ? mentorNavItems : role === "TOKEN" ? foodNavItems : role === "COUNTER" ? counterNavItems : adminNavItems;
  const showFoodSection = role === "ADMIN";

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const handleLogout = () => {
    clearClientSessionCache();
    localStorage.removeItem("token");
    localStorage.removeItem("studentToken");
    localStorage.removeItem("role");
    localStorage.removeItem("studentName");
    localStorage.removeItem("user");
    dispatch({ type: "LOGOUT" });
    router.replace("/login");
  };

  const sidebarContent = (
    <>
      <div className="p-4 lg:p-5 border-b border-border-light">
        <Link href="/attendance" className="flex items-center gap-3 no-underline" onClick={() => setMobileOpen(false)}>
          <Image
            src="/logo.jpeg"
            alt="STIC Logo"
            width={40}
            height={40}
            className="rounded-lg"
          />
          <div>
            <h1
              className="text-[14px] font-bold text-primary leading-tight"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              Intern Management
            </h1>
            <p className="text-[10px] text-text-muted leading-tight mt-0.5">
              Management Portal
            </p>
          </div>
        </Link>
      </div>

      <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
        <p
          className="text-[9px] font-bold text-text-muted uppercase tracking-[0.1em] px-3 mb-3"
          style={{ fontFamily: "Sora, sans-serif" }}
        >
          {role === "MENTOR" ? "Mentor Menu" : role === "TOKEN" ? "Token Desk" : role === "COUNTER" ? "Counter" : "Admin Menu"}
        </p>
        {navItems.map((item) => {
          const isActive =
            pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              onClick={() => setMobileOpen(false)}
              className={`
                flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium no-underline transition-all duration-200
                ${
                  isActive
                    ? "bg-gradient-to-r from-primary to-primary-vivid text-white shadow-md"
                    : "text-text-secondary hover:bg-primary-50 hover:text-primary"
                }
              `}
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              <Icon size={17} strokeWidth={isActive ? 2.2 : 1.8} />
              <span>{item.label}</span>
              {isActive && (
                <ChevronRight size={14} className="ml-auto opacity-70" />
              )}
            </Link>
          );
        })}

        {showFoodSection && (
          <>
            <p
              className="text-[9px] font-bold text-text-muted uppercase tracking-[0.1em] px-3 pt-4 mb-3"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              Night Stay Tokens
            </p>
            {foodNavItems.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onClick={() => setMobileOpen(false)}
                  className={`
                    flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium no-underline transition-all duration-200
                    ${
                      isActive
                        ? "bg-gradient-to-r from-primary to-primary-vivid text-white shadow-md"
                        : "text-text-secondary hover:bg-primary-50 hover:text-primary"
                    }
                  `}
                  style={{ fontFamily: "Sora, sans-serif" }}
                >
                  <Icon size={17} strokeWidth={isActive ? 2.2 : 1.8} />
                  <span>{item.label}</span>
                  {isActive && <ChevronRight size={14} className="ml-auto opacity-70" />}
                </Link>
              );
            })}
          </>
        )}
      </nav>

      <div className="p-3 border-t border-border-light">
        <div className="px-3 py-2 mb-2 rounded-lg bg-surface-elevated border border-border-light flex items-center gap-2.5">
          <div
            className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold ${
              role === "MENTOR" || role === "TOKEN" || role === "COUNTER"
                ? "bg-primary-light text-primary"
                : "bg-primary text-white"
            }`}
          >
            {role === "MENTOR" ? "M" : role === "TOKEN" ? "T" : role === "COUNTER" ? "C" : "A"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-text-primary truncate">
              {userName || (role === "MENTOR" ? "Mentor" : role === "TOKEN" ? "Token Desk" : role === "COUNTER" ? "Counter" : "Administrator")}
            </p>
            <p className="text-[9px] text-text-muted capitalize">
              {role.toLowerCase()} Account
            </p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg text-[13px] font-semibold text-danger hover:bg-danger-light transition-all duration-200 cursor-pointer border-0 bg-transparent"
          style={{ fontFamily: "Sora, sans-serif" }}
        >
          <LogOut size={16} />
          <span>Sign Out</span>
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile Header */}
      <header className="lg:hidden fixed top-0 left-0 right-0 min-h-14 pt-[env(safe-area-inset-top)] bg-surface/95 backdrop-blur-md border-b border-border-light z-50 flex items-center justify-between px-4">
        <Link href="/attendance" className="flex items-center gap-2.5 min-w-0 no-underline" onClick={() => setMobileOpen(false)}>
          <Image
            src="/logo.jpeg"
            alt="STIC Logo"
            width={32}
            height={32}
            className="rounded-lg shrink-0"
          />
          <span
            className="text-[14px] font-bold text-primary truncate"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            Intern Management
          </span>
        </Link>
        <button
          type="button"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(!mobileOpen)}
          className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-lg text-text-secondary hover:text-primary hover:bg-primary-50 transition-colors bg-transparent border-0 cursor-pointer shrink-0"
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </header>

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/30 backdrop-blur-sm z-40"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <aside
        className={`
          lg:hidden fixed top-14 left-0 bottom-0 w-[min(280px,84vw)] pb-[env(safe-area-inset-bottom)] bg-surface border-r border-border-light z-50
          flex flex-col shadow-xl transform transition-transform duration-300 ease-out
          ${mobileOpen ? "translate-x-0" : "-translate-x-full pointer-events-none"}
        `}
      >
        {sidebarContent}
      </aside>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex fixed left-0 top-0 bottom-0 w-[240px] bg-surface border-r border-border-light flex-col z-50">
        {sidebarContent}
      </aside>
    </>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import {
  LayoutDashboard, Users, UserRoundPlus, GraduationCap, Wallet,
  BriefcaseBusiness, Megaphone, ChartNoAxesCombined, FileBadge,
  Building2, ShieldCheck, Settings, Bell, Menu, PanelLeftClose, PanelLeftOpen, X, LogOut, BookText, ClipboardCheck
} from "lucide-react";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ROLE_DEFAULTS, type ModuleKey, type Role } from "@/lib/access-control";

type NavigationItem = { label: string; href: string; Icon: LucideIcon };
type NavigationGroup = { label: string; items: NavigationItem[] };

const groups: NavigationGroup[] = [
  { label: "OVERVIEW", items: [{ label: "Dashboard", href: "/", Icon: LayoutDashboard }, { label: "Students", href: "/students", Icon: Users }, { label: "Admissions", href: "/admissions", Icon: UserRoundPlus }, { label: "Examinations", href: "/examinations", Icon: GraduationCap }, { label: "Fees & payments", href: "/fees", Icon: Wallet }] },
  { label: "SCHOOL", items: [{ label: "Attendance", href: "/attendance", Icon: ClipboardCheck }, { label: "Staff", href: "/staff", Icon: BriefcaseBusiness }, { label: "Notices", href: "/notices", Icon: Megaphone }, { label: "Reports", href: "/reports", Icon: ChartNoAxesCombined }, { label: "Certificates", href: "/certificates", Icon: FileBadge }, { label: "Hostel", href: "/hostel", Icon: Building2 }] },
  { label: "ADMINISTRATION", items: [{ label: "Users & permissions", href: "/users", Icon: ShieldCheck }, { label: "Admin notes", href: "/admin-notes", Icon: BookText }, { label: "Settings", href: "/settings", Icon: Settings }] }
];

export default function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const userName = session?.user?.name?.trim() || "School administrator";
  const userRole = session?.user?.role
    ? session.user.role.replace(/_/g, " ").replace(/\b\w/g, letter => letter.toUpperCase())
    : "School administrator";
  const initials = userName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "BN";
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [academicYear, setAcademicYear] = useState("Loading academic year…");

  useEffect(() => {
    setCollapsed(window.localStorage.getItem("brightenova-sidebar-collapsed") === "true");
  }, []);

  useEffect(() => {
    window.localStorage.setItem("brightenova-sidebar-collapsed", String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (status !== "authenticated") {
      if (status === "unauthenticated") setAcademicYear("Academic year unavailable");
      return;
    }

    const controller = new AbortController();
    setAcademicYear("Loading academic year…");

    fetch("/api/academic-years", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Unable to load academic year");
        return response.json();
      })
      .then(data => {
        const current = (data.academicYears || []).find((year: { isActive?: boolean; name?: string }) => year.isActive);
        setAcademicYear(current?.name || "No active academic year");
      })
      .catch(error => {
        if (error instanceof Error && error.name === "AbortError") return;
        setAcademicYear("Academic year unavailable");
      });

    return () => controller.abort();
  }, [status]);

  const toggleSidebar = () => setCollapsed(value => !value);
  if (pathname === "/login") return <>{children}</>;

  const role = session?.user?.role as Role | undefined;
  const permissions = session?.user?.permissions;
  const allowedItems = groups.flatMap(group => group.items).filter(item => {
    if (item.href === "/admin-notes") return role === "school_admin";
    const moduleByPath: Record<string, ModuleKey> = { "/": "dashboard", "/students": "students", "/admissions": "admissions", "/examinations": "examinations", "/fees": "fees", "/staff": "staff", "/notices": "notices", "/reports": "reports", "/certificates": "certificates", "/hostel": "hostel", "/attendance": "attendance", "/users": "users", "/settings": "settings" };
    const moduleKey = moduleByPath[item.href];
    return role === "school_admin" || (role ? (permissions?.[moduleKey] ?? ROLE_DEFAULTS[role]?.[moduleKey] ?? false) : false);
  });
  const visibleGroups = groups.map(group => ({ ...group, items: group.items.filter(item => allowedItems.includes(item)) })).filter(group => group.items.length > 0);
  const current = allowedItems.find(item => item.href === pathname);
  const title = current?.label ?? "Workspace";

  return (
    <div className={"workspace-shell " + (collapsed ? "sidebar-collapsed " : "") + (mobileOpen ? "mobile-sidebar-open" : "")}>
      <aside className="sidebar workspace-sidebar">
        <div className="workspace-brand-row"><Link href="/" className="brand workspace-brand">
          <div className="brandmark"><GraduationCap size={22}/></div>
          <div><b>Brightenova</b><small>{academicYear}</small></div>
        </Link><button type="button" className="sidebar-collapse-button" onClick={toggleSidebar} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>{collapsed ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>}</button></div>
        {visibleGroups.map(group => (
          <div className="navgroup" key={group.label}>
            <p>{group.label}</p>
            {group.items.map(({ label, href, Icon }) => (
              <Link key={href} href={href} className={"navitem " + (pathname === href ? "selected" : "")} aria-current={pathname === href ? "page" : undefined}>
                <Icon size={18}/><span>{label}</span>
              </Link>
            ))}
          </div>
        ))}
        <div className="sidebar-bottom">
          <div className="profile"><div className="avatar">{initials}</div><div><b>{userName}</b><small>{userRole}</small></div><button type="button" onClick={() => signOut({ callbackUrl: "/login" })} aria-label="Log out" title="Log out" className="profile-logout"><LogOut size={16}/><span>Logout</span></button></div>
        </div>
      </aside>
      {mobileOpen && <button type="button" className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)}/>}
      <main className="workspace-main">
        <header className="topbar workspace-topbar">
          <div className="crumb"><button type="button" className="mobile-menu-button" onClick={() => setMobileOpen(value => !value)} aria-label={mobileOpen ? "Close navigation" : "Open navigation"}>{mobileOpen ? <X size={19}/> : <Menu size={19}/>}</button><span>Workspace</span><b>/</b><strong>{title}</strong></div>
          <div className="topactions"><button className="iconbutton" aria-label="Notifications"><Bell size={18}/></button><div className="avatar small">{initials}</div><button type="button" onClick={() => signOut({ callbackUrl: "/login" })} aria-label="Log out" title="Log out" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 10px", border: "1px solid var(--border, #e5e7eb)", borderRadius: 8, background: "transparent", cursor: "pointer", whiteSpace: "nowrap" }}><LogOut size={16}/><span>Logout</span></button></div>
        </header>
        <div className={"workspace-content " + (pathname === "/" ? "dashboard-workspace-content" : "")}>{children}</div>
      </main>
    </div>
  );
}

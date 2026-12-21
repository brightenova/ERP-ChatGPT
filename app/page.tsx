"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { ArrowUpRight, BriefcaseBusiness, CircleAlert, GraduationCap, Plus, UserRoundPlus, Users, Wallet } from "lucide-react";
import { ROLE_DEFAULTS, type Role } from "@/lib/access-control";

type DashboardStudent = {
  _id: string;
  admissionNumber: string;
  name: string;
  className: string;
  section: string;
  status: string;
};
type OverviewMetrics = {
  activeStudents: number;
  activeOrOnLeaveStaff: number;
  feeCollected: number;
  admissionApplications: number;
};

export default function Home() {
  const { data: session, status } = useSession();
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [metricsError, setMetricsError] = useState("");
  const [recentStudents, setRecentStudents] = useState<DashboardStudent[]>([]);
  const [studentsError, setStudentsError] = useState("");
  const role = session?.user?.role as Role | undefined;
  const canViewReports = role === "school_admin" || Boolean(
    role && (session?.user?.permissions?.reports ?? ROLE_DEFAULTS[role]?.reports),
  );
  const canViewStudents = role === "school_admin" || Boolean(
    role && (session?.user?.permissions?.students ?? ROLE_DEFAULTS[role]?.students),
  );
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  }, []);
  const today = useMemo(() => new Intl.DateTimeFormat("en-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  }).format(new Date()), []);

  useEffect(() => {
    if (status !== "authenticated" || !canViewReports) return;
    let active = true;
    fetch("/api/reports/overview", { cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Dashboard summary could not be loaded.");
        if (active) setMetrics(data.metrics);
      })
      .catch(error => { if (active) setMetricsError(error instanceof Error ? error.message : "Dashboard summary could not be loaded."); });
    return () => { active = false; };
  }, [status, canViewReports]);

  useEffect(() => {
    if (status !== "authenticated" || !canViewStudents) return;
    let active = true;
    fetch("/api/students?page=1&pageSize=5", { cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Student records could not be loaded.");
        if (active) setRecentStudents(data.students || []);
      })
      .catch(error => { if (active) setStudentsError(error instanceof Error ? error.message : "Student records could not be loaded."); });
    return () => { active = false; };
  }, [status, canViewStudents]);

  return (
    <div className="content">
      <div className="welcome">
        <div>
          <div className="eyebrow"><span className="live-dot" /> {today}</div>
          <h1>{greeting}, {session?.user?.name?.trim() || "there"}</h1>
          <p>Here is the latest information available from your school records.</p>
        </div>
        {role === "school_admin" || (role && (session?.user?.permissions?.admissions ?? ROLE_DEFAULTS[role]?.admissions)) ? (
          <button className="primary" onClick={() => { window.location.href = "/admissions"; }}>
            <Plus size={17} /> New admission
          </button>
        ) : null}
      </div>

      <div className="stats">
        <Stat title="Active students" value={metrics ? metrics.activeStudents.toLocaleString("en-IN") : "—"} note={canViewReports ? "Active enrolments" : "Reports permission required"} icon={<Users />} color="blue" />
        <Stat title="Staff members" value={metrics ? metrics.activeOrOnLeaveStaff.toLocaleString("en-IN") : "—"} note={canViewReports ? "Active or on leave" : "Reports permission required"} icon={<BriefcaseBusiness />} color="violet" />
        <Stat title="Fee collection" value={metrics ? "₹" + metrics.feeCollected.toLocaleString("en-IN") : "—"} note={canViewReports ? "Recorded payments" : "Reports permission required"} icon={<Wallet />} color="green" />
        <Stat title="Admission applications" value={metrics ? metrics.admissionApplications.toLocaleString("en-IN") : "—"} note={canViewReports ? "Applications received" : "Reports permission required"} icon={<UserRoundPlus />} color="orange" />
      </div>

      {metricsError ? <p className="dashboard-feedback" role="status"><CircleAlert size={16} /> {metricsError}</p> : null}

      <div className="bottomgrid">
        <section className="panel students">
          <div className="panelhead">
            <div><h2>Latest student records</h2><p>Most recently added students</p></div>
            {canViewStudents ? <button className="textbutton" onClick={() => { window.location.href = "/students"; }}>View all <ArrowUpRight size={15} /></button> : null}
          </div>
          {!canViewStudents ? <p className="dashboard-empty">You do not have permission to view student records.</p> : studentsError ? <p className="dashboard-feedback" role="status">{studentsError}</p> : recentStudents.length === 0 ? <p className="dashboard-empty">No student records are available yet.</p> : (
            <table>
              <thead><tr><th>STUDENT</th><th>CLASS</th><th>STATUS</th></tr></thead>
              <tbody>{recentStudents.map(student => (
                <tr key={student._id}>
                  <td><div className="studentcell"><div className="studentpic">{student.name.split(" ").map(part => part[0]).join("").slice(0, 2)}</div><div><b>{student.name}</b><small>{student.admissionNumber}</small></div></div></td>
                  <td>{student.className} · {student.section}</td>
                  <td><span className={"status " + student.status}>{student.status}</span></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </section>
        <section className="panel schedule">
          <div className="panelhead"><div><h2>Dashboard summary</h2><p>Live data availability</p></div><GraduationCap size={19} /></div>
          <div className="dashboard-summary-row"><span>Reports and financial summary</span><b>{canViewReports ? (metrics ? "Loaded" : metricsError ? "Unavailable" : "Loading") : "Restricted"}</b></div>
          <div className="dashboard-summary-row"><span>Student directory</span><b>{canViewStudents ? (studentsError ? "Unavailable" : "Available") : "Restricted"}</b></div>
          <p className="dashboard-note">Dashboard figures are read from school records. Items without a connected data source are not displayed as sample information.</p>
        </section>
      </div>
      <footer>© {new Date().getFullYear()} Brightenova <span>School management, made simpler.</span></footer>
    </div>
  );
}

function Stat({ title, value, note, icon, color }: {
  title: string;
  value: string;
  note: string;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className="stat">
      <div className="stathead"><span>{title}</span><div className={"staticon " + color}>{icon}</div></div>
      <div className="statvalue">{value}</div>
      <div className="statfoot"><small>{note}</small></div>
    </div>
  );
}

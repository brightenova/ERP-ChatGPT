"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, CheckCheck, ClipboardCheck, LoaderCircle, RefreshCw, Save, Search, Users } from "lucide-react";
import "./attendance.css";

type SchoolClass = { _id: string; name: string; sections: string[]; isActive: boolean };
type AcademicYear = { _id: string; name: string; isActive: boolean; status: string };
type Student = { _id: string; name: string; admissionNumber: string; rollNumber?: string; className: string; section: string };
type AttendanceStatus = "present" | "absent" | "late" | "leave";
type Mark = { status: AttendanceStatus | ""; remarks: string };
type SavedRecord = { studentId: string; status: AttendanceStatus; remarks?: string };
type ApiResponse = { students: Student[]; attendance: { records: SavedRecord[]; markedByName: string; updatedAt: string } | null; className: string; academicYearName: string };

const localDateKey = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
};
const statusLabel: Record<AttendanceStatus, string> = { present: "Present", absent: "Absent", late: "Late", leave: "On leave" };
const errorText = (error: unknown) => error instanceof Error ? error.message : "Something went wrong.";

export default function AttendancePage() {
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classId, setClassId] = useState("");
  const [section, setSection] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [dateKey, setDateKey] = useState(localDateKey);
  const [students, setStudents] = useState<Student[]>([]);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [search, setSearch] = useState("");
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savedBy, setSavedBy] = useState("");
  const [savedAt, setSavedAt] = useState("");

  useEffect(() => {
    let live = true;
    Promise.all([
      fetch("/api/classes", { cache: "no-store" }).then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to load classes."); return data.classes as SchoolClass[]; }),
      fetch("/api/academic-years", { cache: "no-store" }).then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to load academic years."); return data.academicYears as AcademicYear[]; }),
    ]).then(([classRows, yearRows]) => {
      if (!live) return;
      const activeClasses = (classRows || []).filter(item => item.isActive);
      const availableYears = (yearRows || []).filter(item => item.status !== "completed" || item.isActive);
      setClasses(activeClasses);
      setYears(availableYears);
      const firstClass = activeClasses[0];
      const activeYear = availableYears.find(item => item.isActive) || availableYears[0];
      if (firstClass) { setClassId(firstClass._id); setSection(firstClass.sections[0] || ""); }
      if (activeYear) setAcademicYearId(activeYear._id);
    }).catch(reason => { if (live) setError(errorText(reason)); }).finally(() => { if (live) setLoadingOptions(false); });
    return () => { live = false; };
  }, []);

  const loadRoster = useCallback(async () => {
    if (!classId || !section || !academicYearId || !dateKey) { setStudents([]); setMarks({}); return; }
    setLoadingRoster(true);
    setError("");
    setNotice("");
    try {
      const params = new URLSearchParams({ classId, section, academicYearId, dateKey });
      const response = await fetch("/api/attendance?" + params.toString(), { cache: "no-store" });
      const data = await response.json() as ApiResponse & { error?: string };
      if (!response.ok) throw new Error(data.error || "Unable to load class attendance.");
      setStudents(data.students || []);
      const saved = new Map((data.attendance?.records || []).map(record => [record.studentId, record]));
      const next: Record<string, Mark> = {};
      for (const student of data.students || []) {
        const record = saved.get(student._id);
        next[student._id] = { status: record?.status || "", remarks: record?.remarks || "" };
      }
      setMarks(next);
      setSavedBy(data.attendance?.markedByName || "");
      setSavedAt(data.attendance?.updatedAt || "");
    } catch (reason) {
      setError(errorText(reason));
      setStudents([]);
      setMarks({});
    } finally {
      setLoadingRoster(false);
    }
  }, [classId, section, academicYearId, dateKey]);

  useEffect(() => { if (!loadingOptions) void loadRoster(); }, [loadingOptions, loadRoster]);

  const visibleStudents = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return students;
    return students.filter(student => [student.name, student.admissionNumber, student.rollNumber || ""].some(value => value.toLowerCase().includes(term)));
  }, [students, search]);
  const counts = useMemo(() => {
    const values = Object.values(marks);
    return {
      present: values.filter(mark => mark.status === "present").length,
      absent: values.filter(mark => mark.status === "absent").length,
      late: values.filter(mark => mark.status === "late").length,
      leave: values.filter(mark => mark.status === "leave").length,
      unmarked: values.filter(mark => !mark.status).length,
    };
  }, [marks]);

  function markAll(status: AttendanceStatus) {
    setMarks(current => Object.fromEntries(Object.entries(current).map(([id, mark]) => [id, { ...mark, status }])));
  }

  async function saveAttendance() {
    if (!students.length) return;
    if (counts.unmarked) { setError("Mark every student before saving. " + counts.unmarked + " student(s) are still unmarked."); return; }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId, section, academicYearId, dateKey,
          records: students.map(student => ({ studentId: student._id, status: marks[student._id].status, remarks: marks[student._id].remarks })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save attendance.");
      setNotice("Attendance saved for " + data.saved + " students.");
      setSavedBy("You");
      setSavedAt(new Date().toISOString());
      await loadRoster();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  }

  const selectedClass = classes.find(item => item._id === classId);
  const selectedYear = years.find(item => item._id === academicYearId);
  const dateDisplay = dateKey ? new Date(dateKey + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }) : "";

  return (
    <div className="attendance-page">
      <div className="attendance-heading">
        <div><div className="attendance-eyebrow">TEACHER WORKSPACE <span>·</span> DAILY CLASS RECORD</div><h1>Student attendance</h1><p>Record and update daily attendance for actively enrolled students.</p></div>
        <button className="attendance-refresh" onClick={() => void loadRoster()} disabled={loadingRoster || loadingOptions}><RefreshCw size={15}/> Refresh roster</button>
      </div>

      <section className="attendance-filters">
        <label>CLASS<select value={classId} onChange={event => { const next = classes.find(item => item._id === event.target.value); setClassId(event.target.value); setSection(next?.sections[0] || ""); }} disabled={loadingOptions}><option value="">Select class</option>{classes.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>
        <label>SECTION<select value={section} onChange={event => setSection(event.target.value)} disabled={!selectedClass}><option value="">Select section</option>{(selectedClass?.sections || []).map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        <label>ACADEMIC YEAR<select value={academicYearId} onChange={event => setAcademicYearId(event.target.value)} disabled={loadingOptions}><option value="">Select year</option>{years.map(item => <option key={item._id} value={item._id}>{item.name}{item.isActive ? " · Active" : ""}</option>)}</select></label>
        <label>ATTENDANCE DATE<input type="date" value={dateKey} onChange={event => setDateKey(event.target.value)}/></label>
      </section>

      {error && <div className="attendance-alert error"><AlertCircle size={17}/><span>{error}</span></div>}
      {notice && <div className="attendance-alert success"><Check size={17}/><span>{notice}</span></div>}

      <section className="attendance-summary">
        <div className="attendance-summary-title"><div><h2>{selectedClass?.name || "Select a class"}{section ? " · Section " + section : ""}</h2><p>{selectedYear?.name || "Select an academic year"} · {dateDisplay}</p></div><span className="attendance-total"><Users size={16}/>{students.length} enrolled</span></div>
        <div className="attendance-counts">
          <div><span className="att-dot present"/>Present<strong>{counts.present}</strong></div>
          <div><span className="att-dot absent"/>Absent<strong>{counts.absent}</strong></div>
          <div><span className="att-dot late"/>Late<strong>{counts.late}</strong></div>
          <div><span className="att-dot leave"/>On leave<strong>{counts.leave}</strong></div>
          <div><span className="att-dot unmarked"/>Unmarked<strong>{counts.unmarked}</strong></div>
        </div>
      </section>

      <section className="attendance-panel">
        <div className="attendance-panel-head"><div><h2>Class register</h2><p>{savedAt ? "Last saved " + new Date(savedAt).toLocaleString("en-IN") + (savedBy ? " by " + savedBy : "") : "Attendance has not been saved for this class and date."}</p></div><div className="attendance-tools"><div className="attendance-search"><Search size={15}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Find student..."/></div><button onClick={() => markAll("present")} disabled={!students.length}><CheckCheck size={15}/> All present</button><button onClick={() => markAll("absent")} disabled={!students.length}>All absent</button></div></div>
        <div className="attendance-table-wrap">
          <table className="attendance-table"><thead><tr><th>STUDENT</th><th>ADMISSION NO.</th><th>STATUS</th><th>REMARKS (OPTIONAL)</th></tr></thead><tbody>
            {loadingOptions || loadingRoster ? <tr><td colSpan={4} className="attendance-empty"><LoaderCircle className="attendance-spin" size={18}/> Loading enrolled students…</td></tr> : !visibleStudents.length ? <tr><td colSpan={4} className="attendance-empty">{students.length ? "No students match your search." : "No active students are enrolled in this class, section and academic year."}</td></tr> : visibleStudents.map((student, index) => <tr key={student._id}><td><div className="attendance-student"><span>{student.rollNumber || String(index + 1).padStart(2, "0")}</span><div><b>{student.name}</b><small>{student.className} · Section {student.section}</small></div></div></td><td>{student.admissionNumber}</td><td><select className={"attendance-status " + (marks[student._id]?.status || "unmarked")} value={marks[student._id]?.status || ""} onChange={event => setMarks(current => ({ ...current, [student._id]: { ...current[student._id], status: event.target.value as AttendanceStatus | "" } }))}><option value="">Select status</option><option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option><option value="leave">On leave</option></select></td><td><input className="attendance-remarks" value={marks[student._id]?.remarks || ""} maxLength={250} onChange={event => setMarks(current => ({ ...current, [student._id]: { ...current[student._id], remarks: event.target.value } }))} placeholder="Optional note"/></td></tr>)}
          </tbody></table>
        </div>
        <div className="attendance-footer"><span>{counts.unmarked ? counts.unmarked + " student(s) still need a status." : "All " + students.length + " students have a status selected."}</span><button onClick={() => void saveAttendance()} disabled={saving || loadingRoster || !students.length || counts.unmarked > 0}><Save size={16}/>{saving ? "Saving attendance…" : "Save attendance"}</button></div>
      </section>
      <p className="attendance-footnote"><ClipboardCheck size={14}/> Attendance is saved per class, section, academic year and date. Teachers can reopen and correct the register later.</p>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, BriefcaseBusiness, Building2, CalendarDays, Check, ChevronDown, Mail, MoreHorizontal, Phone, Plus, Search, SlidersHorizontal, UserRound, X } from "lucide-react";
import "./staff.css";

type StaffMember = { id: string; name: string; role: string; department: string; email: string; phone: string; joined: string; status: "Active" | "On leave" | "Inactive"; type: string };

const initialStaff: StaffMember[] = [
  { id: "EMP-1001", name: "Anita Sharma", role: "Principal", department: "Administration", email: "anita.sharma@brighton.edu", phone: "+91 98765 12001", joined: "12 Jun 2018", status: "Active", type: "Leadership" },
  { id: "EMP-1002", name: "Rahul Verma", role: "Senior Mathematics Teacher", department: "Teaching", email: "rahul.verma@brighton.edu", phone: "+91 98765 12002", joined: "04 Apr 2020", status: "Active", type: "Teaching" },
  { id: "EMP-1003", name: "Priya Singh", role: "English Teacher", department: "Teaching", email: "priya.singh@brighton.edu", phone: "+91 98765 12003", joined: "18 Jul 2021", status: "On leave", type: "Teaching" },
  { id: "EMP-1004", name: "Sanjay Kumar", role: "Accountant", department: "Accounts", email: "sanjay.kumar@brighton.edu", phone: "+91 98765 12004", joined: "09 Jan 2019", status: "Active", type: "Administration" },
  { id: "EMP-1005", name: "Neha Gupta", role: "Admission Coordinator", department: "Admissions", email: "neha.gupta@brighton.edu", phone: "+91 98765 12005", joined: "22 Aug 2022", status: "Active", type: "Administration" },
  { id: "EMP-1006", name: "Amit Das", role: "Lab Assistant", department: "Laboratory", email: "amit.das@brighton.edu", phone: "+91 98765 12006", joined: "15 Mar 2023", status: "Inactive", type: "Support" },
];

export default function StaffPage() {
  const [staff, setStaff] = useState(initialStaff);
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("All departments");
  const [status, setStatus] = useState("All status");
  const [selected, setSelected] = useState<StaffMember | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", role: "", department: "Teaching", email: "", phone: "", joined: "" });

  const filtered = useMemo(() => staff.filter(person => {
    const matchesQuery = [person.name, person.id, person.role, person.email].some(value => value.toLowerCase().includes(query.toLowerCase()));
    return matchesQuery && (department === "All departments" || person.department === department) && (status === "All status" || person.status === status);
  }), [staff, query, department, status]);

  const activeCount = staff.filter(person => person.status === "Active").length;
  function addStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const person: StaffMember = { ...form, id: `EMP-${1001 + staff.length}`, status: "Active", type: form.department === "Teaching" ? "Teaching" : "Administration", joined: form.joined || "Not specified" };
    setStaff(current => [person, ...current]);
    setForm({ name: "", role: "", department: "Teaching", email: "", phone: "", joined: "" });
    setShowForm(false);
  }

  return <main className="staff-page">
    <header className="staff-top"><a href="/" className="back-link"><ArrowLeft size={16}/> Dashboard</a><span>School workspace <b>/</b> Staff</span></header>
    <section className="staff-heading"><div><div className="staff-eyebrow"><BriefcaseBusiness size={14}/> PEOPLE DIRECTORY</div><h1>Staff management</h1><p>Manage employee profiles, roles and contact information.</p></div><button className="staff-primary" onClick={() => setShowForm(true)}><Plus size={17}/> Add staff member</button></section>
    <section className="staff-metrics">
      <div><span>Total staff</span><strong>{staff.length}</strong><small><UserRound size={13}/> Across all departments</small></div>
      <div><span>Active employees</span><strong>{activeCount}</strong><small className="metric-green"><Check size={13}/> Currently active</small></div>
      <div><span>On leave</span><strong>{staff.filter(person => person.status === "On leave").length}</strong><small><CalendarDays size={13}/> Leave status records</small></div>
      <div><span>Departments</span><strong>{new Set(staff.map(person => person.department)).size}</strong><small><Building2 size={13}/> Represented in directory</small></div>
    </section>
    <section className="staff-directory">
      <div className="directory-heading"><div><h2>Employee directory</h2><p>{filtered.length} staff records shown</p></div><span className="directory-tag">STAFF RECORDS</span></div>
      <div className="staff-toolbar"><label className="staff-search"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name, ID, role or email..."/></label><label className="staff-filter"><SlidersHorizontal size={15}/><select value={department} onChange={event => setDepartment(event.target.value)}><option>All departments</option>{Array.from(new Set(staff.map(person => person.department))).map(value => <option key={value}>{value}</option>)}</select><ChevronDown size={14}/></label><label className="staff-filter"><select value={status} onChange={event => setStatus(event.target.value)}><option>All status</option><option>Active</option><option>On leave</option><option>Inactive</option></select><ChevronDown size={14}/></label></div>
      <div className="staff-table-wrap"><table className="staff-table"><thead><tr><th>EMPLOYEE</th><th>DESIGNATION</th><th>DEPARTMENT</th><th>CONTACT</th><th>JOINED</th><th>STATUS</th><th></th></tr></thead><tbody>{filtered.map(person => <tr key={person.id} onClick={() => setSelected(person)}><td><div className="staff-person"><div className="staff-avatar">{person.name.split(" ").map(part => part[0]).join("").slice(0, 2)}</div><div><b>{person.name}</b><small>{person.id}</small></div></div></td><td>{person.role}</td><td>{person.department}</td><td><span className="staff-email">{person.email}</span><small className="staff-phone">{person.phone}</small></td><td>{person.joined}</td><td><span className={`staff-status ${person.status.toLowerCase().replace(" ", "-")}`}>{person.status}</span></td><td><button className="staff-more" aria-label={`View ${person.name}`} onClick={event => { event.stopPropagation(); setSelected(person); }}><MoreHorizontal size={18}/></button></td></tr>)}</tbody></table>{filtered.length === 0 && <div className="staff-empty">No staff records match these filters.</div>}</div>
      <div className="staff-table-foot">Showing {filtered.length} of {staff.length} employees <span>Directory data is currently stored in this page session.</span></div>
    </section>
    <p className="staff-disclaimer">Demo interface · Changes are local to this browser session and are not saved to a database.</p>

    {selected && <div className="staff-overlay" onClick={() => setSelected(null)}><section className="staff-modal profile-modal" onClick={event => event.stopPropagation()}><button className="staff-close" onClick={() => setSelected(null)}><X size={19}/></button><div className="profile-hero"><div className="profile-avatar">{selected.name.split(" ").map(part => part[0]).join("").slice(0, 2)}</div><h2>{selected.name}</h2><p>{selected.role}</p><span className={`staff-status ${selected.status.toLowerCase().replace(" ", "-")}`}>{selected.status}</span></div><div className="profile-details"><div><small>Employee ID</small><b>{selected.id}</b></div><div><small>Department</small><b>{selected.department}</b></div><div><small>Date joined</small><b>{selected.joined}</b></div><div><small>Employment group</small><b>{selected.type}</b></div></div><div className="profile-contact"><a href={`mailto:${selected.email}`}><Mail size={16}/>{selected.email}</a><a href={`tel:${selected.phone}`}><Phone size={16}/>{selected.phone}</a></div></section></div>}

    {showForm && <div className="staff-overlay" onClick={() => setShowForm(false)}><section className="staff-modal" onClick={event => event.stopPropagation()}><div className="modal-heading"><div><h2>Add staff member</h2><p>Create a new employee directory record.</p></div><button className="staff-close" onClick={() => setShowForm(false)}><X size={19}/></button></div><form className="staff-form" onSubmit={addStaff}><label>Full name<input required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} placeholder="Enter employee name"/></label><label>Designation<input required value={form.role} onChange={event => setForm({ ...form, role: event.target.value })} placeholder="e.g. Science Teacher"/></label><label>Department<select value={form.department} onChange={event => setForm({ ...form, department: event.target.value })}><option>Teaching</option><option>Administration</option><option>Accounts</option><option>Admissions</option><option>Laboratory</option><option>Support</option></select></label><label>Email address<input type="email" required value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} placeholder="name@school.edu"/></label><label>Phone number<input required value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} placeholder="+91"/></label><label>Date joined<input type="date" value={form.joined} onChange={event => setForm({ ...form, joined: event.target.value })}/></label><div className="staff-form-actions"><button type="button" className="staff-secondary" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="staff-primary"><Plus size={16}/> Save staff record</button></div></form></section></div>}
  </main>;
}

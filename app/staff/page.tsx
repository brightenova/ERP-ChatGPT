"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, BriefcaseBusiness, Building2, CalendarDays, Check, ChevronDown, Mail, MoreHorizontal, Phone, Plus, Search, SlidersHorizontal, UserRound, X, RefreshCw, Pencil, Settings2 } from "lucide-react";
import "./staff.css";

type StaffMember = {
  _id:string; employeeId:string; fullName:string; gender?:string; dateOfBirth?:string; email?:string;
  phone:string; alternatePhone?:string; address?:string; departmentId:string; departmentName:string;
  designation:string; employmentType:"full_time"|"part_time"|"contract"; joiningDate:string;
  qualification?:string; assignedSubjects?:string[]; emergencyContactName?:string; emergencyContactPhone?:string;
  status:"active"|"on_leave"|"inactive"|"resigned"; notes?:string;
};
type Department = {_id:string;name:string;designations:string[];isActive:boolean};
type StaffForm = {
  fullName:string;gender:string;dateOfBirth:string;email:string;phone:string;alternatePhone:string;address:string;
  departmentId:string;designation:string;employmentType:string;joiningDate:string;qualification:string;
  assignedSubjects:string;emergencyContactName:string;emergencyContactPhone:string;status:string;notes:string;
};
const emptyForm:StaffForm={fullName:"",gender:"",dateOfBirth:"",email:"",phone:"",alternatePhone:"",address:"",departmentId:"",designation:"",employmentType:"full_time",joiningDate:"",qualification:"",assignedSubjects:"",emergencyContactName:"",emergencyContactPhone:"",status:"active",notes:""};
const statusNames:Record<string,string>={active:"Active",on_leave:"On leave",inactive:"Inactive",resigned:"Resigned"};
const typeNames:Record<string,string>={full_time:"Full time",part_time:"Part time",contract:"Contract"};
const dateText=(value?:string)=>value?new Date(value).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"—";
async function request<T>(url:string,options?:RequestInit):Promise<T>{
  const response=await fetch(url,{...options,headers:{"Content-Type":"application/json",...options?.headers}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||"The request could not be completed.");
  return data as T;
}
export default function StaffPage(){
  const [staff,setStaff]=useState<StaffMember[]>([]);
  const [departments,setDepartments]=useState<Department[]>([]);
  const [query,setQuery]=useState("");const [department,setDepartment]=useState("all");const [status,setStatus]=useState("all");
  const [selected,setSelected]=useState<StaffMember|null>(null);const [showForm,setShowForm]=useState(false);
  const [editing,setEditing]=useState<StaffMember|null>(null);const [form,setForm]=useState<StaffForm>(emptyForm);
  const [showDepartments,setShowDepartments]=useState(false);
  const [departmentForm,setDepartmentForm]=useState({name:"",designations:""});
  const [editingDepartment,setEditingDepartment]=useState<Department|null>(null);
  const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");const [notice,setNotice]=useState("");const [total,setTotal]=useState(0);
  const refresh=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const [s,d]=await Promise.all([
        request<{staff:StaffMember[];pagination:{total:number}}>("/api/staff?page=1&pageSize=100"),
        request<{departments:Department[]}>("/api/staff/departments")
      ]);
      setStaff(s.staff||[]);setTotal(s.pagination?.total||0);setDepartments(d.departments||[]);
    }catch(e){setError(e instanceof Error?e.message:"Unable to load staff records.");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void refresh();},[refresh]);
  const filtered=useMemo(()=>staff.filter(p=>{
    const term=query.toLowerCase();
    const match=[p.fullName,p.employeeId,p.designation,p.email||"",p.phone].some(v=>v.toLowerCase().includes(term));
    return match&&(department==="all"||p.departmentId===department)&&(status==="all"||p.status===status);
  }),[staff,query,department,status]);
  const activeDepartments=departments.filter(d=>d.isActive);
  const activeCount=staff.filter(s=>s.status==="active").length;
  const leaveCount=staff.filter(s=>s.status==="on_leave").length;
  const selectedDepartment=departments.find(d=>d._id===form.departmentId);
  const initials=(name:string)=>name.split(" ").map(p=>p[0]).join("").slice(0,2).toUpperCase();
  function openCreate(){
    setEditing(null);setForm({...emptyForm,departmentId:activeDepartments[0]?._id||"",joiningDate:new Date().toISOString().slice(0,10)});
    setError("");setShowForm(true);
  }
  async function openProfile(person:StaffMember){
    setError("");setSelected(person);
    try{const data=await request<{staff:StaffMember}>(`/api/staff/${person._id}`);setSelected(data.staff);}
    catch(e){setError(e instanceof Error?e.message:"Unable to load employee profile.");}
  }
  function openEdit(person:StaffMember){
    setSelected(null);setEditing(person);
    setForm({
      fullName:person.fullName,gender:person.gender||"",dateOfBirth:person.dateOfBirth?new Date(person.dateOfBirth).toISOString().slice(0,10):"",
      email:person.email||"",phone:person.phone,alternatePhone:person.alternatePhone||"",address:person.address||"",
      departmentId:person.departmentId,designation:person.designation,employmentType:person.employmentType,
      joiningDate:new Date(person.joiningDate).toISOString().slice(0,10),qualification:person.qualification||"",
      assignedSubjects:(person.assignedSubjects||[]).join(", "),emergencyContactName:person.emergencyContactName||"",
      emergencyContactPhone:person.emergencyContactPhone||"",status:person.status,notes:person.notes||""
    });
    setError("");setShowForm(true);
  }
  async function saveStaff(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setSaving(true);setError("");setNotice("");
    const payload:Record<string,unknown>={...form,gender:form.gender||undefined,dateOfBirth:form.dateOfBirth||undefined,
      email:form.email||"",alternatePhone:form.alternatePhone||undefined,address:form.address||undefined,
      qualification:form.qualification||undefined,assignedSubjects:form.assignedSubjects.split(",").map(x=>x.trim()).filter(Boolean),
      emergencyContactName:form.emergencyContactName||undefined,emergencyContactPhone:form.emergencyContactPhone||undefined,
      notes:form.notes||undefined};
    try{
      if(editing)await request(`/api/staff/${editing._id}`,{method:"PATCH",body:JSON.stringify(payload)});
      else{delete payload.status;await request("/api/staff",{method:"POST",body:JSON.stringify(payload)});}
      setShowForm(false);setNotice(editing?"Employee profile updated.":"Employee record created.");await refresh();
    }catch(e){setError(e instanceof Error?e.message:"Unable to save employee.");}
    finally{setSaving(false);}
  }
  async function saveDepartment(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setSaving(true);setError("");setNotice("");
    const payload={name:departmentForm.name.trim(),designations:departmentForm.designations.split(",").map(x=>x.trim()).filter(Boolean)};
    try{
      if(editingDepartment)await request(`/api/staff/departments/${editingDepartment._id}`,{method:"PATCH",body:JSON.stringify(payload)});
      else await request("/api/staff/departments",{method:"POST",body:JSON.stringify(payload)});
      setDepartmentForm({name:"",designations:""});setEditingDepartment(null);
      setNotice(editingDepartment?"Department updated.":"Department created.");await refresh();
    }catch(e){setError(e instanceof Error?e.message:"Unable to save department.");}
    finally{setSaving(false);}
  }
  async function toggleDepartment(item:Department){
    setError("");setNotice("");
    try{
      await request(`/api/staff/departments/${item._id}`,{method:"PATCH",body:JSON.stringify({isActive:!item.isActive})});
      setNotice(item.isActive?"Department deactivated.":"Department activated.");await refresh();
    }catch(e){setError(e instanceof Error?e.message:"Unable to update department.");}
  }
  return <main className="staff-page">
    <header className="staff-top"><Link href="/" className="back-link"><ArrowLeft size={16}/> Dashboard</Link><span>School workspace <b>/</b> Staff</span><button className="staff-refresh" onClick={()=>void refresh()}><RefreshCw size={14}/> Refresh</button></header>
    <section className="staff-heading"><div><div className="staff-eyebrow"><BriefcaseBusiness size={14}/> PEOPLE DIRECTORY</div><h1>Staff management</h1><p>Manage employee profiles, departments, designations and employment status.</p></div><div className="staff-heading-actions"><button className="staff-secondary" onClick={()=>{setShowDepartments(true);setError("");}}><Settings2 size={15}/> Departments</button><button className="staff-primary" onClick={openCreate}><Plus size={17}/> Add staff member</button></div></section>
    {(error||notice)&&<div className={error?"staff-alert error":"staff-alert"}>{error||notice}<button onClick={()=>{setError("");setNotice("");}}>×</button></div>}
    <section className="staff-metrics">
      <div><span>Total staff</span><strong>{total}</strong><small><UserRound size={13}/> Employee records</small></div>
      <div><span>Active employees</span><strong>{activeCount}</strong><small className="metric-green"><Check size={13}/> Active (first 100 loaded)</small></div>
      <div><span>On leave</span><strong>{leaveCount}</strong><small><CalendarDays size={13}/> On leave (first 100 loaded)</small></div>
      <div><span>Departments</span><strong>{activeDepartments.length}</strong><small><Building2 size={13}/> Active departments</small></div>
    </section>
    <section className="staff-directory">
      <div className="directory-heading"><div><h2>Employee directory</h2><p>{filtered.length} records shown · {total} total records</p></div><span className="directory-tag">LIVE STAFF RECORDS</span></div>
      <div className="staff-toolbar"><label className="staff-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, employee ID, designation, email or phone..."/></label><label className="staff-filter"><SlidersHorizontal size={15}/><select value={department} onChange={e=>setDepartment(e.target.value)}><option value="all">All departments</option>{departments.map(d=><option key={d._id} value={d._id}>{d.name}{d.isActive?"":" (inactive)"}</option>)}</select><ChevronDown size={14}/></label><label className="staff-filter"><select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All status</option><option value="active">Active</option><option value="on_leave">On leave</option><option value="inactive">Inactive</option><option value="resigned">Resigned</option></select><ChevronDown size={14}/></label></div>
      {loading?<div className="staff-empty">Loading employee records…</div>:<div className="staff-table-wrap"><table className="staff-table"><thead><tr><th>EMPLOYEE</th><th>DESIGNATION</th><th>DEPARTMENT</th><th>CONTACT</th><th>JOINED</th><th>STATUS</th><th></th></tr></thead><tbody>{filtered.map(p=><tr key={p._id} onClick={()=>void openProfile(p)}><td><div className="staff-person"><div className="staff-avatar">{initials(p.fullName)}</div><div><b>{p.fullName}</b><small>{p.employeeId}</small></div></div></td><td>{p.designation}</td><td>{p.departmentName}</td><td><span className="staff-email">{p.email||"—"}</span><small className="staff-phone">{p.phone}</small></td><td>{dateText(p.joiningDate)}</td><td><span className={`staff-status ${p.status.replace("_","-")}`}>{statusNames[p.status]}</span></td><td><button className="staff-more" aria-label={`View ${p.fullName}`} onClick={e=>{e.stopPropagation();void openProfile(p);}}><MoreHorizontal size={18}/></button></td></tr>)}</tbody></table>{filtered.length===0&&<div className="staff-empty">{staff.length===0?"No employee records yet. Add your first staff member.":"No staff records match these filters."}</div>}</div>}
      <div className="staff-table-foot">Showing {filtered.length} of {staff.length} loaded employees <span>{total>staff.length?"First 100 records loaded; extended pagination is a future improvement.":"Employee data is loaded from the school database."}</span></div>
    </section>
    <p className="staff-disclaimer">Employee profile changes are saved to the database and audited by the server.</p>

    {selected&&<div className="staff-overlay" onClick={()=>setSelected(null)}><section className="staff-modal profile-modal" onClick={e=>e.stopPropagation()}><button className="staff-close" onClick={()=>setSelected(null)}><X size={19}/></button>{error&&<p className="staff-modal-error">{error}</p>}<div className="profile-hero"><div className="profile-avatar">{initials(selected.fullName)}</div><h2>{selected.fullName}</h2><p>{selected.designation} · {selected.departmentName}</p><span className={`staff-status ${selected.status.replace("_","-")}`}>{statusNames[selected.status]}</span></div><div className="profile-details"><div><small>Employee ID</small><b>{selected.employeeId}</b></div><div><small>Employment type</small><b>{typeNames[selected.employmentType]}</b></div><div><small>Date joined</small><b>{dateText(selected.joiningDate)}</b></div><div><small>Qualification</small><b>{selected.qualification||"—"}</b></div><div><small>Gender</small><b>{selected.gender||"—"}</b></div><div><small>Date of birth</small><b>{dateText(selected.dateOfBirth)}</b></div><div><small>Assigned subjects</small><b>{selected.assignedSubjects?.join(", ")||"—"}</b></div><div><small>Emergency contact</small><b>{selected.emergencyContactName||"—"} {selected.emergencyContactPhone||""}</b></div></div><div className="profile-contact">{selected.email&&<a href={`mailto:${selected.email}`}><Mail size={16}/>{selected.email}</a>}<a href={`tel:${selected.phone}`}><Phone size={16}/>{selected.phone}</a>{selected.alternatePhone&&<span><Phone size={16}/>{selected.alternatePhone}</span>}{selected.address&&<p>{selected.address}</p>}{selected.notes&&<p>{selected.notes}</p>}</div><div className="staff-form-actions"><button className="staff-secondary" onClick={()=>setSelected(null)}>Close</button><button className="staff-primary" onClick={()=>openEdit(selected)}><Pencil size={15}/> Edit profile</button></div></section></div>}

    {showForm&&<div className="staff-overlay" onClick={()=>setShowForm(false)}><section className="staff-modal staff-wide-modal" onClick={e=>e.stopPropagation()}><div className="modal-heading"><div><h2>{editing?"Edit employee profile":"Add staff member"}</h2><p>{editing?editing.employeeId:"Create a new employee record."}</p></div><button className="staff-close" onClick={()=>setShowForm(false)}><X size={19}/></button></div><form className="staff-form" onSubmit={saveStaff}>{error&&<p className="staff-modal-error staff-full-field">{error}</p>}
      <label>Full name<input required maxLength={120} value={form.fullName} onChange={e=>setForm({...form,fullName:e.target.value})}/></label>
      <label>Gender<select value={form.gender} onChange={e=>setForm({...form,gender:e.target.value})}><option value="">Not specified</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></label>
      <label>Date of birth<input type="date" value={form.dateOfBirth} onChange={e=>setForm({...form,dateOfBirth:e.target.value})}/></label>
      <label>Email address<input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
      <label>Phone number<input required minLength={5} maxLength={25} value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label>
      <label>Alternate phone<input value={form.alternatePhone} onChange={e=>setForm({...form,alternatePhone:e.target.value})}/></label>
      <label>Department<select required value={form.departmentId} onChange={e=>setForm({...form,departmentId:e.target.value,designation:""})}><option value="">Select department</option>{activeDepartments.map(d=><option key={d._id} value={d._id}>{d.name}</option>)}</select></label>
      <label>Designation<select required value={form.designation} onChange={e=>setForm({...form,designation:e.target.value})}><option value="">Select designation</option>{(selectedDepartment?.designations||[]).map(d=><option key={d} value={d}>{d}</option>)}</select></label>
      <label>Employment type<select value={form.employmentType} onChange={e=>setForm({...form,employmentType:e.target.value})}><option value="full_time">Full time</option><option value="part_time">Part time</option><option value="contract">Contract</option></select></label>
      <label>Joining date<input type="date" required value={form.joiningDate} onChange={e=>setForm({...form,joiningDate:e.target.value})}/></label>
      {editing&&<label>Employment status<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option value="active">Active</option><option value="on_leave">On leave</option><option value="inactive">Inactive</option><option value="resigned">Resigned</option></select></label>}
      <label>Qualification<input value={form.qualification} onChange={e=>setForm({...form,qualification:e.target.value})} placeholder="e.g. B.Ed, M.Sc"/></label>
      <label>Assigned subjects<input value={form.assignedSubjects} onChange={e=>setForm({...form,assignedSubjects:e.target.value})} placeholder="Comma-separated subjects"/></label>
      <label>Emergency contact name<input value={form.emergencyContactName} onChange={e=>setForm({...form,emergencyContactName:e.target.value})}/></label>
      <label>Emergency contact phone<input value={form.emergencyContactPhone} onChange={e=>setForm({...form,emergencyContactPhone:e.target.value})}/></label>
      <label className="staff-full-field">Address<textarea rows={2} value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/></label>
      <label className="staff-full-field">Internal notes<textarea rows={2} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
      <div className="staff-form-actions"><button type="button" className="staff-secondary" onClick={()=>setShowForm(false)}>Cancel</button><button type="submit" className="staff-primary" disabled={saving||!activeDepartments.length}>{saving?"Saving…":editing?"Save changes":"Create employee"}</button></div>
    </form></section></div>}

    {showDepartments&&<div className="staff-overlay" onClick={()=>{setShowDepartments(false);setEditingDepartment(null);}}><section className="staff-modal staff-department-modal" onClick={e=>e.stopPropagation()}><div className="modal-heading"><div><h2>Departments & designations</h2><p>Maintain the department list used in employee profiles.</p></div><button className="staff-close" onClick={()=>setShowDepartments(false)}><X size={19}/></button></div><form className="staff-dept-form" onSubmit={saveDepartment}>{error&&<p className="staff-modal-error">{error}</p>}<label>Department name<input required maxLength={80} value={departmentForm.name} onChange={e=>setDepartmentForm({...departmentForm,name:e.target.value})} placeholder="e.g. Teaching"/></label><label>Designations <small>Comma-separated list</small><textarea required rows={2} value={departmentForm.designations} onChange={e=>setDepartmentForm({...departmentForm,designations:e.target.value})} placeholder="Teacher, Head of Department"/></label><div className="staff-form-actions"><button type="button" className="staff-secondary" onClick={()=>{setEditingDepartment(null);setDepartmentForm({name:"",designations:""});}}>Clear</button><button className="staff-primary" disabled={saving}>{saving?"Saving…":editingDepartment?"Update department":"Add department"}</button></div></form><div className="staff-dept-list">{departments.map(d=><div className="staff-dept-row" key={d._id}><div><b>{d.name}</b><small>{d.designations.join(" · ")}</small><em>{d.isActive?"Active":"Inactive"}</em></div><button className="staff-secondary" onClick={()=>{setEditingDepartment(d);setDepartmentForm({name:d.name,designations:d.designations.join(", ")});}}>Edit</button><button className="staff-secondary" onClick={()=>void toggleDepartment(d)}>{d.isActive?"Deactivate":"Activate"}</button></div>)}</div></section></div>}
  </main>;
}

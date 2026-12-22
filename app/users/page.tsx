"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, KeyRound, LoaderCircle, Plus, Search, ShieldCheck, Users, X } from "lucide-react";
import "./users.css";

type Role = "school_admin" | "principal" | "accountant" | "teacher" | "receptionist";
type ModuleKey = "dashboard" | "students" | "admissions" | "examinations" | "fees" | "staff" | "notices" | "reports" | "certificates" | "hostel" | "attendance" | "users" | "settings";
type UserRow = { _id: string; name: string; email: string; role: Role; permissions?: Partial<Record<ModuleKey, boolean>>; isActive: boolean; mustChangePassword: boolean; lastLoginAt?: string | null; createdAt?: string };
type ApiResult<T> = T & { error?: string };
const roles: Role[] = ["school_admin", "principal", "accountant", "teacher", "receptionist"];
const modules: { key: ModuleKey; label: string }[] = [
  {key:"dashboard",label:"Dashboard"},{key:"students",label:"Student Management"},{key:"admissions",label:"Admission Management"},
  {key:"examinations",label:"Examination & Results"},{key:"fees",label:"Fees & Payments"},{key:"staff",label:"Staff Management"},
  {key:"notices",label:"Notices & Communication"},{key:"reports",label:"Reports & Analytics"},{key:"certificates",label:"Certificates & Documents"},
  {key:"hostel",label:"Hostel Management"},{key:"attendance",label:"Student Attendance"},{key:"users",label:"Users & Permissions"},{key:"settings",label:"Settings & Administration"}
];
const roleLabels: Record<Role,string> = {school_admin:"School Admin",principal:"Principal",accountant:"Accountant",teacher:"Teacher",receptionist:"Receptionist"};
const roleDefaults: Record<Role,ModuleKey[]> = {
  school_admin: modules.map(m=>m.key),
  principal:["dashboard","students","admissions","examinations","fees","staff","notices","reports","certificates","hostel","attendance"],
  accountant:["dashboard","students","fees","notices","reports"],
  teacher:["dashboard","students","examinations","notices","attendance"],
  receptionist:["dashboard","students","admissions","notices","certificates"]
};
async function api<T>(url:string, init?:RequestInit):Promise<ApiResult<T>> {
  const response = await fetch(url,{...init,headers:{"Content-Type":"application/json",...(init?.headers||{})}});
  const data = await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error || (response.status===403?"You do not have permission to manage user accounts.":"Request failed."));
  return data as ApiResult<T>;
}
function dateLabel(value?:string|null){if(!value)return "Never";const d=new Date(value);return Number.isNaN(d.getTime())?"—":d.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});}
export default function UsersPage(){
 const [users,setUsers]=useState<UserRow[]>([]),[total,setTotal]=useState(0),[page,setPage]=useState(1),[pages,setPages]=useState(1);
 const [query,setQuery]=useState(""),[roleFilter,setRoleFilter]=useState(""),[activeFilter,setActiveFilter]=useState("");
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [modal,setModal]=useState(false),[editing,setEditing]=useState<UserRow|null>(null),[detail,setDetail]=useState<UserRow|null>(null);
 const [name,setName]=useState(""),[email,setEmail]=useState(""),[role,setRole]=useState<Role>("teacher"),[active,setActive]=useState(true),[password,setPassword]=useState("");
 const [overrides,setOverrides]=useState<Partial<Record<ModuleKey,boolean>>>({});
 const [resetTarget,setResetTarget]=useState<UserRow|null>(null),[resetPassword,setResetPassword]=useState("");
 const [tab,setTab]=useState<"accounts"|"roles">("accounts");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const params=new URLSearchParams({page:String(page),pageSize:"20"});
   if(query.trim())params.set("search",query.trim());
   if(roleFilter)params.set("role",roleFilter);
   if(activeFilter)params.set("active",activeFilter);
   const data=await api<{users:UserRow[];pagination:{total:number;pages:number}}>(`/api/users?${params}`);
   setUsers(data.users||[]);setTotal(data.pagination?.total||0);setPages(Math.max(1,data.pagination?.pages||1));
  }catch(e){setError(e instanceof Error?e.message:"Unable to load user accounts.");}
  finally{setLoading(false);}
 },[page,query,roleFilter,activeFilter]);
 useEffect(()=>{void load();},[load]);
 const activeCount=useMemo(()=>users.filter(u=>u.isActive).length,[users]);
 function openCreate(){setEditing(null);setName("");setEmail("");setRole("teacher");setActive(true);setPassword("");setOverrides({});setModal(true);setError("");}
 async function openEdit(user:UserRow){
  setBusy(true);setError("");
  try{const d=await api<{user:UserRow}>(`/api/users/${user._id}`);const u=d.user;setEditing(u);setName(u.name);setEmail(u.email);setRole(u.role);setActive(u.isActive);setPassword("");setOverrides(u.permissions||{});setModal(true);}
  catch(e){setError(e instanceof Error?e.message:"Unable to load user.");}
  finally{setBusy(false);}
 }
 function toggleOverride(key:ModuleKey,value:"inherit"|"allow"|"deny"){
  setOverrides(old=>{const next={...old};if(value==="inherit")delete next[key];else next[key]=value==="allow";return next;});
 }
 async function saveUser(){
  setError("");setNotice("");
  if(name.trim().length<2||!email.includes("@")){setError("Enter a valid name and email address.");return;}
  if(!editing&&password.length<12){setError("Temporary password must contain at least 12 characters.");return;}
  setBusy(true);
  try{
   if(editing){
    await api<{user:UserRow}>(`/api/users/${editing._id}`,{method:"PATCH",body:JSON.stringify({name:name.trim(),email:email.trim(),role,isActive:active,permissions:overrides})});
    setNotice("User account updated.");
   }else{
    const created=await api<{user:{id:string}}>("/api/users",{method:"POST",body:JSON.stringify({name:name.trim(),email:email.trim(),password,role})});
    if(Object.keys(overrides).length)await api<{user:UserRow}>(`/api/users/${created.user.id}`,{method:"PATCH",body:JSON.stringify({permissions:overrides})});
    setNotice("Account created. The user must change the temporary password after signing in.");
   }
   setModal(false);await load();
  }catch(e){setError(e instanceof Error?e.message:"Unable to save user account.");}
  finally{setBusy(false);}
 }
 async function resetUserPassword(){
  if(!resetTarget||resetPassword.length<12){setError("Password must contain at least 12 characters.");return;}
  setBusy(true);setError("");setNotice("");
  try{await api<{message:string}>(`/api/users/${resetTarget._id}/password`,{method:"POST",body:JSON.stringify({password:resetPassword})});setNotice(`Temporary password reset for ${resetTarget.name}. They must change it at next sign-in.`);setResetTarget(null);setResetPassword("");}
  catch(e){setError(e instanceof Error?e.message:"Unable to reset password.");}
  finally{setBusy(false);}
 }
 async function showDetails(user:UserRow){setBusy(true);setError("");try{const d=await api<{user:UserRow}>(`/api/users/${user._id}`);setDetail(d.user);}catch(e){setError(e instanceof Error?e.message:"Unable to load user details.");}finally{setBusy(false);}}
 function exportUsers(){const rows=[["Name","Email","Role","Status","Last login"],...users.map(u=>[u.name,u.email,roleLabels[u.role],u.isActive?"Active":"Inactive",dateLabel(u.lastLoginAt)])];const csv=rows.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")).join("\r\n");const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="school-user-accounts.csv";a.click();URL.revokeObjectURL(url);}
 return <div className="users-page">
  <div className="users-heading"><div><div className="users-eyebrow">ADMINISTRATION • ACCESS CONTROL</div><h1>Users &amp; Permissions</h1><p>Create staff accounts, assign system roles and manage individual module access.</p></div><button className="users-primary" onClick={openCreate}><Plus size={16}/> Add user</button></div>
  <div className="users-stats"><div><span className="us-icon blue"><Users/></span><small>Matching accounts</small><b>{total}</b><em>Current filter results</em></div><div><span className="us-icon green"><ShieldCheck/></span><small>Active on this page</small><b>{activeCount}</b><em>Can sign in</em></div><div><span className="us-icon violet"><KeyRound/></span><small>System roles</small><b>{roles.length}</b><em>Predefined access profiles</em></div><div><span className="us-icon amber"><Users/></span><small>Current page</small><b>{page} / {pages}</b><em>20 accounts per page</em></div></div>
  <div className="users-tabs"><button className={tab==="accounts"?"active":""} onClick={()=>setTab("accounts")}>User accounts</button><button className={tab==="roles"?"active":""} onClick={()=>setTab("roles")}>Role overview</button></div>
  {error&&<div className="users-alert error" role="alert">{error}</div>}{notice&&<div className="users-alert success" role="status">{notice}</div>}
  {tab==="accounts"&&<section className="users-panel"><div className="up-head"><div><h2>System users</h2><p>Account records stored in the school database.</p></div><button className="users-outline" onClick={exportUsers}>Export current page</button></div><div className="users-toolbar"><div className="users-search"><Search size={16}/><input placeholder="Search name or email..." value={query} onChange={e=>{setPage(1);setQuery(e.target.value)}}/></div><div className="users-filter"><select value={roleFilter} onChange={e=>{setPage(1);setRoleFilter(e.target.value)}}><option value="">All roles</option>{roles.map(r=><option key={r} value={r}>{roleLabels[r]}</option>)}</select></div><div className="users-filter"><select value={activeFilter} onChange={e=>{setPage(1);setActiveFilter(e.target.value)}}><option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option></select></div><span>{total} accounts</span></div>
   <div className="users-table-wrap"><table className="users-table"><thead><tr><th>USER</th><th>ROLE</th><th>LAST LOGIN</th><th>STATUS</th><th>SECURITY</th><th>ACTIONS</th></tr></thead><tbody>{!loading&&users.map(u=><tr key={u._id}><td><div className="user-cell"><span>{u.name.split(" ").map(x=>x[0]).join("").slice(0,2).toUpperCase()}</span><div><b>{u.name}</b><small>{u.email}</small></div></div></td><td><span className={"role-pill "+u.role.replace("_","-")}>{roleLabels[u.role]}</span></td><td>{dateLabel(u.lastLoginAt)}</td><td><span className={"account-status "+(u.isActive?"active":"inactive")}>{u.isActive?"Active":"Inactive"}</span></td><td>{u.mustChangePassword?<span className="account-status inactive">Password change required</span>:<span className="account-status active">Password set</span>}</td><td><div className="user-actions"><button className="users-outline" onClick={()=>void showDetails(u)}>View</button><button className="users-outline" onClick={()=>void openEdit(u)}>Edit</button><button className="users-outline" onClick={()=>{setResetTarget(u);setResetPassword("");setError("");}}>Reset password</button></div></td></tr>)}</tbody></table>{loading&&<div className="users-empty"><LoaderCircle className="users-spinner"/> Loading accounts…</div>}{!loading&&users.length===0&&<div className="users-empty">No accounts match these filters.</div>}</div>
   <div className="users-pagination"><span>Showing {users.length} of {total} accounts</span><div><button className="users-outline" disabled={page<=1||loading} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page} of {pages}</span><button className="users-outline" disabled={page>=pages||loading} onClick={()=>setPage(p=>p+1)}>Next</button></div></div>
  </section>}
  {tab==="roles"&&<section className="role-cards">{roles.map(r=><div className="role-card" key={r}><div className="role-card-icon"><ShieldCheck size={19}/></div><span className="role-card-label">SYSTEM ROLE DEFAULT</span><h3>{roleLabels[r]}</h3><p>{r==="school_admin"?"Full school ERP administration and configuration.":r==="principal"?"School leadership, academic oversight and operational reports.":r==="accountant"?"Fee collection and financial reporting workflows.":r==="teacher"?"Student information, examinations and notices.":"Front-office admissions and student document workflows."}</p><div className="role-card-foot"><span>{roleDefaults[r].length} default modules</span><button onClick={()=>{setTab("accounts");setRoleFilter(r);setPage(1)}}>View users <ArrowUpRight size={14}/></button></div></div>)}</section>}
  {modal&&<div className="users-overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setModal(false)}}><div className="users-modal users-modal-wide"><div className="um-head"><div><span>ACCOUNT MANAGEMENT</span><h2>{editing?"Edit user account":"Create user account"}</h2><p>{editing?"Update account details and individual permission overrides.":"New accounts require a temporary password and must change it after sign-in."}</p></div><button onClick={()=>setModal(false)} disabled={busy}><X size={19}/></button></div><div className="um-form"><label>FULL NAME</label><input value={name} onChange={e=>setName(e.target.value)} maxLength={100} placeholder="Enter staff member name"/><label>EMAIL ADDRESS</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} maxLength={254} placeholder="name@school.edu"/><label>ROLE</label><select value={role} onChange={e=>setRole(e.target.value as Role)}>{roles.map(r=><option key={r} value={r}>{roleLabels[r]}</option>)}</select>{!editing&&<><label>TEMPORARY PASSWORD</label><input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} placeholder="At least 12 characters"/><p className="account-security-note"><KeyRound size={14}/> The account will be required to change this password after first sign-in.</p></>}<label>ACCOUNT STATUS</label><button type="button" className={"status-toggle "+(active?"on":"")} onClick={()=>setActive(v=>!v)}><span/>{active?"Active — user can sign in":"Inactive — sign-in disabled"}</button>
  <div className="permission-editor"><div><b>Individual module permissions</b><p>Inherit uses the selected role default. Allow or deny overrides that default for this account.</p></div><div className="permission-editor-list">{modules.map(m=><div className="permission-editor-row" key={m.key}><span>{m.label}</span><select value={overrides[m.key]===undefined?"inherit":overrides[m.key]?"allow":"deny"} onChange={e=>toggleOverride(m.key,e.target.value as "inherit"|"allow"|"deny")}><option value="inherit">Inherit role</option><option value="allow">Allow</option><option value="deny">Deny</option></select></div>)}</div></div>
  {error&&<div className="users-alert error">{error}</div>}</div><div className="um-foot"><button className="users-outline" onClick={()=>setModal(false)} disabled={busy}>Cancel</button><button className="users-primary" onClick={()=>void saveUser()} disabled={busy}>{busy?<LoaderCircle className="users-spinner"/>:null}{editing?"Save changes":"Create account"}</button></div></div></div>}
  {resetTarget&&<div className="users-overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setResetTarget(null)}}><div className="users-modal"><div className="um-head"><div><span>ACCOUNT SECURITY</span><h2>Reset password</h2><p>Set a temporary password for {resetTarget.name}.</p></div><button onClick={()=>setResetTarget(null)}><X size={19}/></button></div><div className="um-form"><label>NEW TEMPORARY PASSWORD</label><input type="password" autoComplete="new-password" minLength={12} value={resetPassword} onChange={e=>setResetPassword(e.target.value)} placeholder="At least 12 characters"/><p className="account-security-note"><KeyRound size={14}/> The user will be required to change this password at their next sign-in.</p>{error&&<div className="users-alert error">{error}</div>}</div><div className="um-foot"><button className="users-outline" onClick={()=>setResetTarget(null)}>Cancel</button><button className="users-primary" disabled={busy} onClick={()=>void resetUserPassword()}>{busy?"Resetting…":"Reset password"}</button></div></div></div>}
  {detail&&<div className="users-overlay users-detail-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setDetail(null)}}><section className="users-modal users-detail-modal" role="dialog" aria-modal="true" aria-labelledby="user-detail-title"><header className="users-detail-head"><div className="users-detail-heading"><span className="users-detail-avatar">{detail.name.split(/\\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join("").toUpperCase()}</span><div><span className="users-detail-eyebrow">ACCOUNT PROFILE</span><h2 id="user-detail-title">{detail.name}</h2><p>{detail.email}</p><div className="users-detail-badges"><span className={"role-pill "+detail.role.replace("_","-")}>{roleLabels[detail.role]}</span><span className={"account-status "+(detail.isActive?"active":"inactive")}>{detail.isActive?"Active account":"Inactive account"}</span></div></div></div><button className="users-detail-close" aria-label="Close user profile" onClick={()=>setDetail(null)}><X size={19}/></button></header><div className="users-detail-body"><section className="users-detail-section"><div className="users-detail-section-title"><div><span>ACCOUNT INFORMATION</span><h3>Profile overview</h3></div></div><div className="users-detail-info-grid"><div><small>Full name</small><b>{detail.name}</b></div><div><small>Email address</small><b>{detail.email}</b></div><div><small>Account role</small><b>{roleLabels[detail.role]}</b></div><div><small>Account status</small><b className={detail.isActive?"detail-positive":"detail-muted"}>{detail.isActive?"Active":"Inactive"}</b></div><div><small>Last login</small><b>{dateLabel(detail.lastLoginAt)}</b></div><div><small>Account created</small><b>{dateLabel(detail.createdAt)}</b></div></div></section><section className="users-detail-section"><div className="users-detail-section-title"><div><span>LOGIN SECURITY</span><h3>Password status</h3></div><span className={"users-detail-security "+(detail.mustChangePassword?"pending":"complete")}>{detail.mustChangePassword?"Action required":"Set up complete"}</span></div><p className="users-detail-security-copy">{detail.mustChangePassword?"This user must update their temporary password at the next sign-in.":"The user has completed the required password update."}</p></section><section className="users-detail-section"><div className="users-detail-section-title"><div><span>ACCESS CONTROL</span><h3>Module permission overrides</h3></div><span className="users-detail-count">{modules.filter(m=>detail.permissions?.[m.key]!==undefined).length} overrides</span></div><p className="users-detail-permission-help">These settings override the selected role’s default access. Inherited permissions are not listed as overrides.</p><div className="users-detail-permissions">{modules.map(m=>{const value=detail.permissions?.[m.key];return <div className="users-detail-permission" key={m.key}><span>{m.label}</span><span className={"users-detail-permission-state "+(value===undefined?"inherited":value?"allowed":"denied")}>{value===undefined?"Inherit role":value?"Allowed":"Denied"}</span></div>})}</div></section></div><footer className="users-detail-foot"><button className="users-outline" onClick={()=>setDetail(null)}>Close</button><button className="users-primary" onClick={()=>{setDetail(null);void openEdit(detail)}}>Edit account</button></footer></section></div>}
 </div>;
}

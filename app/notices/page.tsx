"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Bell, CalendarDays, Check, ChevronDown, Clock3, Eye, Megaphone, Plus, Search, Send, SlidersHorizontal, Users, X } from "lucide-react";
import "./notices.css";

type Notice = { id: string; title: string; category: string; audience: string; date: string; author: string; status: "Published" | "Draft" | "Scheduled"; body: string; pinned?: boolean };

const initialNotices: Notice[] = [
 { id:"NOT-2025-014", title:"Annual Sports Day – Event Schedule", category:"Events", audience:"All students & staff", date:"15 Jul 2025", author:"Admin Sharma", status:"Published", pinned:true, body:"Our Annual Sports Day will be held on the school grounds. Students should report to their class teachers at the scheduled time and come in their house uniforms. Detailed event timings will be shared by class coordinators." },
 { id:"NOT-2025-013", title:"Term 1 Fee Payment Reminder", category:"Fees", audience:"Parents & guardians", date:"14 Jul 2025", author:"Accounts Office", status:"Published", body:"This is a reminder that the Term 1 fee installment is due shortly. Please contact the accounts office for a copy of the fee statement or clarification on your balance." },
 { id:"NOT-2025-012", title:"Updated Examination Guidelines", category:"Examinations", audience:"Classes 6–10", date:"12 Jul 2025", author:"Examination Cell", status:"Published", body:"Students should review the examination guidelines and reporting instructions before their upcoming assessments. Please reach out to the examination cell for any questions." },
 { id:"NOT-2025-011", title:"Staff Meeting – Monthly Review", category:"Staff", audience:"Teaching & administrative staff", date:"18 Jul 2025", author:"Principal", status:"Scheduled", body:"The monthly staff review meeting will cover academic updates, school operations and upcoming events. Department representatives should bring their updates." },
 { id:"NOT-2025-010", title:"Welcome Note for New Session", category:"General", audience:"All students & staff", date:"01 Jul 2025", author:"Admin Sharma", status:"Draft", body:"A warm welcome to all students and staff for the new academic session. We look forward to a productive and engaging year." }
];

export default function NoticesPage() {
 const [notices, setNotices] = useState(initialNotices);
 const [query, setQuery] = useState("");
 const [category, setCategory] = useState("All categories");
 const [status, setStatus] = useState("All status");
 const [selected, setSelected] = useState<Notice | null>(null);
 const [showForm, setShowForm] = useState(false);
 const [form, setForm] = useState({ title:"", category:"General", audience:"All students & staff", date:"", body:"" });
 const filtered = useMemo(() => notices.filter(item =>
   (item.title + item.id + item.body).toLowerCase().includes(query.toLowerCase()) &&
   (category === "All categories" || item.category === category) &&
   (status === "All status" || item.status === status)
 ), [notices, query, category, status]);
 const published = notices.filter(item => item.status === "Published").length;
 function saveNotice(event: React.FormEvent<HTMLFormElement>, publish: boolean) {
   event.preventDefault();
   const item: Notice = { ...form, id:`NOT-2025-${String(15 + notices.length).padStart(3,"0")}`, date:form.date ? new Date(form.date + "T00:00:00").toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}) : "Date not set", author:"Admin Sharma", status:publish ? "Published" : "Draft" };
   setNotices(current => [item, ...current]);
   setForm({ title:"", category:"General", audience:"All students & staff", date:"", body:"" });
   setShowForm(false);
 }
 function togglePin(item: Notice) { setNotices(current => current.map(notice => notice.id === item.id ? { ...notice, pinned:!notice.pinned } : notice)); setSelected(null); }

 return <main className="notices-page">
  <header className="notices-top"><a href="/" className="notices-back"><ArrowLeft size={16}/> Dashboard</a><span>School workspace <b>/</b> Notices</span></header>
  <section className="notices-heading"><div><div className="notices-eyebrow"><Megaphone size={14}/> SCHOOL COMMUNICATION</div><h1>Notices & communication</h1><p>Create and manage announcements for students, parents and staff.</p></div><button className="notice-primary" onClick={()=>setShowForm(true)}><Plus size={17}/> Create notice</button></section>
  <section className="notice-stats">
   <div><span>Total notices</span><strong>{notices.length}</strong><small><Megaphone size={13}/> All announcements</small></div>
   <div><span>Published</span><strong>{published}</strong><small className="notice-green"><Check size={13}/> Visible to audience</small></div>
   <div><span>Scheduled</span><strong>{notices.filter(item=>item.status==="Scheduled").length}</strong><small><CalendarDays size={13}/> Upcoming notices</small></div>
   <div><span>Drafts</span><strong>{notices.filter(item=>item.status==="Draft").length}</strong><small><Clock3 size={13}/> Not yet published</small></div>
  </section>
  <section className="notices-board">
   <div className="notice-board-head"><div><h2>Notice board</h2><p>Review announcements and their publication status.</p></div><span className="notice-count">{filtered.length} RECORDS</span></div>
   <div className="notice-toolbar"><label className="notice-search"><Search size={17}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search notices..."/></label><label className="notice-select"><SlidersHorizontal size={15}/><select value={category} onChange={event=>setCategory(event.target.value)}><option>All categories</option>{["General","Events","Fees","Examinations","Staff","Admissions","Hostel"].map(value=><option key={value}>{value}</option>)}</select><ChevronDown size={14}/></label><label className="notice-select"><select value={status} onChange={event=>setStatus(event.target.value)}><option>All status</option><option>Published</option><option>Scheduled</option><option>Draft</option></select><ChevronDown size={14}/></label></div>
   <div className="notice-list">{filtered.map(item=><article className="notice-item" key={item.id}><div className="notice-symbol"><Bell size={18}/></div><div className="notice-main"><div className="notice-item-meta"><span>{item.category}</span>{item.pinned&&<em>PINNED</em>}</div><button className="notice-title" onClick={()=>setSelected(item)}>{item.title}</button><p>{item.body}</p><div className="notice-details"><span><Users size={13}/>{item.audience}</span><span><CalendarDays size={13}/>{item.date}</span><span>By {item.author}</span></div></div><div className="notice-side"><span className={`notice-status ${item.status.toLowerCase()}`}>{item.status}</span><button className="notice-view" onClick={()=>setSelected(item)}><Eye size={15}/> View</button></div></article>)}{filtered.length===0&&<div className="notice-empty">No notices match your search or filters.</div>}</div>
   <div className="notice-foot">Showing {filtered.length} of {notices.length} notices <span>Demo records · Local page state only</span></div>
  </section>
  <p className="notice-disclaimer">Demo interface · Notices are not sent as email, SMS or WhatsApp messages.</p>

  {selected&&<div className="notice-overlay" onClick={()=>setSelected(null)}><section className="notice-modal" onClick={event=>event.stopPropagation()}><button className="notice-close" onClick={()=>setSelected(null)}><X size={19}/></button><div className="notice-modal-tag">{selected.category} · {selected.id}</div><h2>{selected.title}</h2><div className="notice-modal-meta"><span className={`notice-status ${selected.status.toLowerCase()}`}>{selected.status}</span><span>{selected.date}</span><span>By {selected.author}</span></div><div className="notice-modal-audience"><Users size={15}/> Audience: {selected.audience}</div><p className="notice-body">{selected.body}</p><div className="notice-modal-actions"><button className="notice-secondary" onClick={()=>togglePin(selected)}>{selected.pinned?"Unpin notice":"Pin notice"}</button><button className="notice-primary" onClick={()=>setSelected(null)}>Close</button></div></section></div>}

  {showForm&&<div className="notice-overlay" onClick={()=>setShowForm(false)}><section className="notice-modal create-notice-modal" onClick={event=>event.stopPropagation()}><div className="notice-modal-head"><div><h2>Create notice</h2><p>Prepare an announcement for your school community.</p></div><button className="notice-close" onClick={()=>setShowForm(false)}><X size={19}/></button></div><form className="notice-form" onSubmit={event=>saveNotice(event,true)}><label>Notice title<input required value={form.title} onChange={event=>setForm({...form,title:event.target.value})} placeholder="Enter a clear announcement title"/></label><div className="notice-form-row"><label>Category<select value={form.category} onChange={event=>setForm({...form,category:event.target.value})}>{["General","Events","Fees","Examinations","Staff","Admissions","Hostel"].map(value=><option key={value}>{value}</option>)}</select></label><label>Audience<select value={form.audience} onChange={event=>setForm({...form,audience:event.target.value})}>{["All students & staff","Parents & guardians","Teaching & administrative staff","Classes 1–5","Classes 6–10","Hostel residents"].map(value=><option key={value}>{value}</option>)}</select></label></div><label>Publication date<input type="date" value={form.date} onChange={event=>setForm({...form,date:event.target.value})}/></label><label>Notice content<textarea required rows={5} value={form.body} onChange={event=>setForm({...form,body:event.target.value})} placeholder="Write the announcement details..."/></label><div className="notice-form-actions"><button type="button" className="notice-secondary" onClick={()=>saveNotice({preventDefault:()=>{}} as React.FormEvent<HTMLFormElement>,false)}>Save draft</button><button type="submit" className="notice-primary"><Send size={15}/> Publish notice</button></div></form></section></div>}
 </main>;
}

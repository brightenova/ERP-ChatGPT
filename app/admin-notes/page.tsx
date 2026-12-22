"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useSession } from "next-auth/react";
import { BookText, FileText, Pin, Plus, Search, Pencil, Trash2, X, Save, LockKeyhole } from "lucide-react";
import "./admin-notes.css";

type Note = { _id: string; title: string; content: string; isPinned: boolean; createdAt: string; updatedAt: string };
type NoteForm = { title: string; content: string; isPinned: boolean };
const emptyForm: NoteForm = { title: "", content: "", isPinned: false };

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...options?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Unable to complete the request.");
  return data as T;
}
function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}
export default function AdminNotesPage() {
  const { data: session, status } = useSession();
  const [notes, setNotes] = useState<Note[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<Note | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<NoteForm>(emptyForm);
  const [deleting, setDeleting] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("search", query.trim());
      const result = await api<{ notes: Note[] }>(`/api/admin-notes?${params.toString()}`);
      setNotes(result.notes || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load notes.");
    } finally { setLoading(false); }
  }, [query]);

  useEffect(() => {
    if (status === "authenticated" && session?.user?.role === "school_admin") void load();
    else if (status === "unauthenticated") setLoading(false);
  }, [status, session?.user?.role, load]);

  const pinnedCount = useMemo(() => notes.filter(note => note.isPinned).length, [notes]);
  function openCreate() { setEditing(null); setForm(emptyForm); setFormOpen(true); setError(""); }
  function openEdit(note: Note) { setEditing(note); setForm({ title: note.title, content: note.content, isPinned: note.isPinned }); setFormOpen(true); setError(""); }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.title.trim() || !form.content.trim()) { setError("Add a title and note content."); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      if (editing) await api(`/api/admin-notes/${editing._id}`, { method: "PATCH", body: JSON.stringify(form) });
      else await api("/api/admin-notes", { method: "POST", body: JSON.stringify(form) });
      setFormOpen(false);
      setMessage(editing ? "Note updated." : "Note saved.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save note."); }
    finally { setSaving(false); }
  }

  async function togglePin(note: Note) {
    setError(""); setMessage("");
    try { await api(`/api/admin-notes/${note._id}`, { method: "PATCH", body: JSON.stringify({ isPinned: !note.isPinned }) }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to update note."); }
  }

  async function deleteNote(note: Note) {
    if (!window.confirm(`Delete “${note.title}”? This cannot be undone.`)) return;
    setDeleting(note._id); setError(""); setMessage("");
    try { await api(`/api/admin-notes/${note._id}`, { method: "DELETE" }); setMessage("Note deleted."); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to delete note."); }
    finally { setDeleting(null); }
  }

  if (status === "loading") return <div className="admin-notes-page"><div className="admin-notes-loading">Loading administrator workspace…</div></div>;
  if (session?.user?.role !== "school_admin") return <div className="admin-notes-page"><section className="admin-notes-denied"><LockKeyhole size={28}/><h1>Administrator access only</h1><p>This private notes area is available only to the school administrator.</p></section></div>;

  return <main className="admin-notes-page">
    <header className="admin-notes-heading"><div><div className="admin-notes-eyebrow"><LockKeyhole size={13}/> PRIVATE ADMIN WORKSPACE</div><h1>My notes</h1><p>Keep private reminders, follow-ups and working notes in one place.</p></div><button className="admin-note-primary" onClick={openCreate}><Plus size={16}/> New note</button></header>
    {(error || message) && <div className={error ? "admin-note-alert error" : "admin-note-alert"} role={error ? "alert" : "status"}>{error || message}<button onClick={() => { setError(""); setMessage(""); }} aria-label="Dismiss"><X size={15}/></button></div>}
    <section className="admin-note-summary"><div><span><FileText size={16}/></span><small>Total notes</small><strong>{notes.length}</strong></div><div><span><Pin size={16}/></span><small>Pinned notes</small><strong>{pinnedCount}</strong></div><div className="admin-note-privacy"><LockKeyhole size={19}/><p>Only the school administrator can view or manage these notes. They are not shown to other staff accounts.</p></div></section>
    <section className="admin-note-board"><div className="admin-note-board-head"><div><h2>Saved notes</h2><p>Your private notes, newest updates first.</p></div><label className="admin-note-search"><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search your notes…"/></label></div>
      {loading ? <div className="admin-note-empty">Loading notes…</div> : notes.length ? <div className="admin-note-grid">{notes.map(note => <article className={note.isPinned ? "admin-note-card pinned" : "admin-note-card"} key={note._id}><div className="admin-note-card-top"><span>{note.isPinned ? <><Pin size={12}/> PINNED</> : <><BookText size={13}/> NOTE</>}</span><div><button onClick={() => void togglePin(note)} aria-label={note.isPinned ? "Unpin note" : "Pin note"} title={note.isPinned ? "Unpin" : "Pin"}><Pin size={15}/></button><button onClick={() => openEdit(note)} aria-label="Edit note" title="Edit"><Pencil size={15}/></button><button onClick={() => void deleteNote(note)} disabled={deleting === note._id} aria-label="Delete note" title="Delete"><Trash2 size={15}/></button></div></div><h3>{note.title}</h3><p className="admin-note-content">{note.content}</p><footer>Updated {dateLabel(note.updatedAt)}</footer></article>)}</div> : <div className="admin-note-empty"><BookText size={25}/><strong>{query ? "No matching notes" : "No notes yet"}</strong><span>{query ? "Try a different search." : "Create a note to keep an important reminder or detail handy."}</span>{!query && <button className="admin-note-primary" onClick={openCreate}><Plus size={15}/> Create your first note</button>}</div>}
      <div className="admin-note-board-foot">{notes.length} {notes.length === 1 ? "note" : "notes"} shown · Private to school admin</div>
    </section>
    {formOpen && <div className="admin-note-overlay" onClick={() => setFormOpen(false)}><section className="admin-note-modal" role="dialog" aria-modal="true" aria-labelledby="admin-note-form-title" onClick={event => event.stopPropagation()}><header><div><span>PRIVATE NOTE</span><h2 id="admin-note-form-title">{editing ? "Edit note" : "Create a note"}</h2></div><button onClick={() => setFormOpen(false)} aria-label="Close"><X size={18}/></button></header><form onSubmit={event => void saveNote(event)}><label>Title<input autoFocus maxLength={160} required value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} placeholder="e.g. Follow up with accounts team"/></label><label>Note<textarea required maxLength={20000} rows={9} value={form.content} onChange={event => setForm({ ...form, content: event.target.value })} placeholder="Write your private note here…"/></label><label className="admin-note-pin-check"><input type="checkbox" checked={form.isPinned} onChange={event => setForm({ ...form, isPinned: event.target.checked })}/> Pin this note to the top</label>{error && <p className="admin-note-form-error">{error}</p>}<footer><button type="button" className="admin-note-secondary" onClick={() => setFormOpen(false)}>Cancel</button><button className="admin-note-primary" disabled={saving}><Save size={15}/>{saving ? "Saving…" : editing ? "Save changes" : "Save note"}</button></footer></form></section></div>}
  </main>;
}

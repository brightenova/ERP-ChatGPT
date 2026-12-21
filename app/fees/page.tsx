"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Plus, Search, Download, Wallet, ReceiptIndianRupee, Users, Clock3, Eye, Printer, CheckCircle2, RefreshCw, FileText } from "lucide-react";
import "./fees.css";

// Fee API records have endpoint-specific shapes; keep the shared record alias explicit at this boundary.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;
type Student = AnyRecord;
type Invoice = AnyRecord;
type Payment = AnyRecord;
type Structure = AnyRecord;
const rupee = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(n || 0));
const dateText = (v: string | Date) => v ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const today = () => new Date().toISOString().slice(0, 10);
async function api<T = AnyRecord>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...options?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The request could not be completed.");
  return data as T;
}
function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows.map(row => row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  link.download = filename; link.click(); URL.revokeObjectURL(link.href);
}
export default function Fees() {
  const [tab, setTab] = useState("Invoices");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [structures, setStructures] = useState<Structure[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<AnyRecord[]>([]);
  const [years, setYears] = useState<AnyRecord[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<"structure" | "invoice" | "payment" | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [detailPayments, setDetailPayments] = useState<Payment[]>([]);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [invoiceFilter, setInvoiceFilter] = useState("all");
  const [invoiceStudentId, setInvoiceStudentId] = useState("");
  const [invoiceFeeStructureId, setInvoiceFeeStructureId] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [i, p, f, s, c, y] = await Promise.all([
        api<{ invoices: Invoice[] }>("/api/fee-invoices?page=1&pageSize=100"),
        api<{ payments: Payment[] }>("/api/fee-payments?page=1&pageSize=100"),
        api<{ feeStructures: Structure[] }>("/api/fee-structures"),
        api<{ students: Student[] }>("/api/students?page=1&pageSize=100&status=active"),
        api<{ classes: AnyRecord[] }>("/api/classes"),
        api<{ academicYears: AnyRecord[] }>("/api/academic-years"),
      ]);
      setInvoices(i.invoices || []); setPayments(p.payments || []); setStructures(f.feeStructures || []);
      setStudents(s.students || []); setClasses(c.classes || []); setYears(y.academicYears || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load fee data."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const filteredInvoices = useMemo(() => invoices.filter(x => {
    const matchesStatus = invoiceFilter === "all" || x.status === invoiceFilter;
    const term = query.toLowerCase();
    const matchesQuery = !term || [x.studentName, x.admissionNumber, x.invoiceNumber, x.className, x.feeStructureName].some(v => String(v || "").toLowerCase().includes(term));
    return matchesStatus && matchesQuery;
  }), [invoices, invoiceFilter, query]);
  const filteredPayments = useMemo(() => payments.filter(x => {
    const matchesStatus = status === "all" || x.paymentMethod === status;
    const term = query.toLowerCase();
    return matchesStatus && (!term || [x.studentName, x.admissionNumber, x.receiptNumber, x.transactionReference].some(v => String(v || "").toLowerCase().includes(term)));
  }), [payments, status, query]);
  const outstanding = invoices.reduce((sum, x) => sum + Number(x.dueAmount || 0), 0);
  const collected = payments.reduce((sum, x) => sum + Number(x.amount || 0), 0);
  const overdue = invoices.filter(x => x.status !== "paid" && new Date(x.dueDate) < new Date(new Date().toDateString())).length;

  async function openInvoice(invoice: Invoice) {
    setSelectedInvoice(invoice); setError("");
    try {
      const data = await api<{ invoice: Invoice; payments: Payment[] }>(`/api/fee-invoices/${invoice._id}`);
      setSelectedInvoice(data.invoice); setDetailPayments(data.payments || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load invoice."); }
  }
  async function submitStructure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const form = new FormData(event.currentTarget);
    const items = String(form.get("items") || "").split("\n").map(line => line.trim()).filter(Boolean).map((line, index) => {
      const [name, amount] = line.split("|").map(x => x.trim());
      return { code: name.toUpperCase().replace(/[^A-Z0-9]+/g, "_").slice(0, 30) || `FEE_${index + 1}`, name, amount: Number(amount) };
    });
    try {
      await api("/api/fee-structures", { method: "POST", body: JSON.stringify({ name: form.get("name"), classId: form.get("classId"), academicYearId: form.get("academicYearId"), frequency: form.get("frequency"), items }) });
      setModal(null); setNotice("Fee structure created."); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create fee structure."); }
    finally { setSaving(false); }
  }
  async function submitInvoice(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      await api("/api/fee-invoices", { method: "POST", body: JSON.stringify({ studentId: form.get("studentId"), feeStructureId: form.get("feeStructureId"), billingPeriod: form.get("billingPeriod") || undefined, dueDate: form.get("dueDate") }) });
      setModal(null); setNotice("Invoice generated successfully."); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to generate invoice."); }
    finally { setSaving(false); }
  }
  async function submitPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedInvoice) return;
    setSaving(true); setError(""); setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await api<{ payment: Payment; invoice: Invoice }>(`/api/fee-invoices/${selectedInvoice._id}/payments`, { method: "POST", body: JSON.stringify({ amount: Number(form.get("amount")), paymentMethod: form.get("paymentMethod"), transactionReference: form.get("transactionReference"), paidAt: form.get("paidAt"), remarks: form.get("remarks") }) });
      setReceipt(result.payment); setSelectedInvoice(result.invoice); setModal(null); await refresh(); await openInvoice(result.invoice);
      setNotice("Payment recorded and receipt number generated.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to record payment."); }
    finally { setSaving(false); }
  }
  function exportPayments() {
    downloadCsv("fee-payments.csv", [["Receipt","Student","Admission No.","Amount","Method","Reference","Paid At"], ...filteredPayments.map(p => [p.receiptNumber,p.studentName,p.admissionNumber,p.amount,p.paymentMethod,p.transactionReference || "",dateText(p.paidAt)])]);
  }
  function exportInvoices() {
    downloadCsv("fee-invoices.csv", [["Invoice","Student","Admission No.","Class","Fee Plan","Billing Period","Total","Paid","Due","Due Date","Status"], ...filteredInvoices.map(x => [x.invoiceNumber,x.studentName,x.admissionNumber,x.className,x.feeStructureName,x.billingPeriod || "",x.totalAmount,x.paidAmount,x.dueAmount,dateText(x.dueDate),x.status])]);
  }
  const activeYears = years.filter(y => y.status !== "completed");
  const availableStructures = structures.filter(x => x.isActive);
  const selectedInvoiceStructure = availableStructures.find(x => x._id === invoiceFeeStructureId);
  const invoiceFrequency = selectedInvoiceStructure?.frequency;

  return <main className="fee-shell">
    <header className="fee-top"><Link href="/">← Workspace</Link><span>/</span><b>Fees & Payments</b><div className="fee-topright"><span>Live fee records</span><button className="fee-btn light" onClick={() => void refresh()}><RefreshCw size={14}/> Refresh</button></div></header>
    <section className="fee-content">
      <div className="fee-heading"><div><div className="fee-kicker">ACCOUNTS WORKSPACE</div><h1>Fees & Payments</h1><p>Configure fee plans, generate invoices, record manual collections and issue receipts.</p></div><div className="fee-actions"><button className="fee-btn light" onClick={() => { setError(""); setModal("structure"); }}><Plus size={15}/> Fee structure</button><button className="fee-btn primary" onClick={() => { setError(""); setInvoiceStudentId(""); setInvoiceFeeStructureId(""); setModal("invoice"); }}><FileText size={15}/> Generate invoice</button></div></div>
      <div className="fee-stats">
        <Stat icon={<Wallet/>} label="Collected (loaded records)" value={rupee(collected)} sub={`${payments.length} payment records`} color="green"/>
        <Stat icon={<ReceiptIndianRupee/>} label="Outstanding (loaded records)" value={rupee(outstanding)} sub="Unpaid invoice balances" color="amber"/>
        <Stat icon={<Users/>} label="Active students loaded" value={String(students.length)} sub="Student directory" color="blue"/>
        <Stat icon={<Clock3/>} label="Overdue invoices" value={String(overdue)} sub="Past due date, not fully paid" color="violet"/>
      </div>
      {(error || notice) && <div className={error ? "fee-alert error" : "fee-alert"}>{error || notice}<button onClick={() => { setError(""); setNotice(""); }}>×</button></div>}
      <div className="fee-panel">
        <div className="fee-panelhead"><div><h2>Fee management</h2><p>Database-backed invoices, collections and fee configuration</p></div><div className="fee-tabs">{["Invoices","Payments","Fee structures"].map(t => <button key={t} className={tab === t ? "active" : ""} onClick={() => { setTab(t); setQuery(""); }}>{t}</button>)}</div></div>
        {tab !== "Fee structures" && <div className="fee-tools"><div className="fee-search"><Search size={15}/><input placeholder={tab === "Payments" ? "Search student, receipt or reference..." : "Search student, invoice or fee plan..."} value={query} onChange={e => setQuery(e.target.value)}/></div>
          {tab === "Payments" ? <select value={status} onChange={e => setStatus(e.target.value)}><option value="all">All methods</option><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option><option value="cheque">Cheque</option></select> : <select value={invoiceFilter} onChange={e => setInvoiceFilter(e.target.value)}><option value="all">All invoice statuses</option><option value="unpaid">Unpaid</option><option value="partial">Partially paid</option><option value="paid">Paid</option><option value="overdue">Overdue</option></select>}
          <button className="fee-btn light" onClick={tab === "Payments" ? exportPayments : exportInvoices}><Download size={14}/> Export CSV</button>
        </div>}
        {loading ? <div className="fee-empty">Loading fee records…</div> : tab === "Invoices" ? <div className="fee-tablewrap"><table className="fee-table"><thead><tr><th>STUDENT</th><th>INVOICE</th><th>FEE PLAN</th><th>DUE DATE</th><th>TOTAL</th><th>PAID</th><th>BALANCE</th><th>STATUS</th><th></th></tr></thead><tbody>{filteredInvoices.map(x => <tr key={x._id}><td><div className="fee-person"><span>{String(x.studentName || "?").split(" ").map((v: string) => v[0]).join("")}</span><b>{x.studentName}<small>{x.admissionNumber} · {x.className}-{x.section}</small></b></div></td><td><b className="fee-paymentid">{x.invoiceNumber}</b></td><td>{x.feeStructureName}{x.billingPeriod && <small className="fee-period-label">{x.billingPeriod.startsWith("term-") ? `Term ${x.billingPeriod.slice(5)}` : x.billingPeriod === "annual" ? "Annual" : x.billingPeriod === "one-time" ? "One time" : x.billingPeriod}</small>}</td><td>{dateText(x.dueDate)}</td><td className="fee-amount">{rupee(x.totalAmount)}</td><td>{rupee(x.paidAmount)}</td><td className="fee-amount">{rupee(x.dueAmount)}</td><td><span className={"fee-status " + (x.status === "paid" ? "done" : x.status === "overdue" ? "pending" : "partial")}>{x.status}</span></td><td><button className="fee-eye" title="View invoice" onClick={() => void openInvoice(x)}><Eye size={15}/></button></td></tr>)}</tbody></table>{filteredInvoices.length === 0 && <div className="fee-empty">No invoices found. Generate an invoice to get started.</div>}</div>
        : tab === "Payments" ? <div className="fee-tablewrap"><table className="fee-table"><thead><tr><th>STUDENT</th><th>RECEIPT</th><th>DATE</th><th>METHOD</th><th>REFERENCE</th><th>AMOUNT</th><th></th></tr></thead><tbody>{filteredPayments.map(p => <tr key={p._id}><td><div className="fee-person"><span>{String(p.studentName || "?").split(" ").map((v: string) => v[0]).join("")}</span><b>{p.studentName}<small>{p.admissionNumber}</small></b></div></td><td><b className="fee-paymentid">{p.receiptNumber}</b></td><td>{dateText(p.paidAt)}</td><td><span className="fee-method">{p.paymentMethod?.replace("_", " ")}</span></td><td>{p.transactionReference || "—"}</td><td className="fee-amount">{rupee(p.amount)}</td><td><button className="fee-eye" title="Receipt" onClick={() => setReceipt(p)}><Eye size={15}/></button></td></tr>)}</tbody></table>{filteredPayments.length === 0 && <div className="fee-empty">No payments match this search.</div>}</div>
        : <div className="fee-structures"><div className="fee-structhead"><div><h3>Configured fee plans</h3><p>Fee items and amounts by class and academic year</p></div><button className="fee-btn primary" onClick={() => { setError(""); setModal("structure"); }}><Plus size={14}/> Add structure</button></div><div className="fee-tablewrap"><table className="fee-table"><thead><tr><th>PLAN</th><th>CLASS</th><th>ACADEMIC YEAR</th><th>FREQUENCY</th><th>ITEMS</th><th>TOTAL</th><th>STATUS</th></tr></thead><tbody>{structures.map(f => <tr key={f._id}><td><b>{f.name}</b></td><td>{f.className}</td><td>{f.academicYearName}</td><td>{f.frequency}</td><td>{(f.items || []).map((x: AnyRecord) => x.name).join(", ")}</td><td className="fee-amount">{rupee(f.totalAmount)}</td><td><span className={"fee-status " + (f.isActive ? "done" : "pending")}>{f.isActive ? "Active" : "Archived"}</span></td></tr>)}</tbody></table>{structures.length === 0 && <div className="fee-empty">No fee structures configured yet.</div>}</div></div>}
        <div className="fee-foot"><span>{tab === "Payments" ? `Showing ${filteredPayments.length} of ${payments.length} loaded payments` : tab === "Invoices" ? `Showing ${filteredInvoices.length} of ${invoices.length} loaded invoices` : `${structures.length} fee structures`}</span><span>List is limited to the latest 100 records.</span></div>
      </div>
      <div className="fee-bottom"><div><ReceiptIndianRupee size={18}/><div><b>Receipts & reconciliation</b><p>Open a payment receipt to review and print the receipt details.</p></div><button onClick={() => setTab("Payments")}>View payments ↗</button></div><div><FileText size={18}/><div><b>Invoice balances</b><p>Review outstanding amounts and record partial or full payments.</p></div><button onClick={() => setTab("Invoices")}>View invoices ↗</button></div></div>
      <footer className="fee-footer">Accounts workspace <span>Connected to authenticated fee APIs · exports include loaded records</span></footer>
    </section>

    {modal === "structure" && <div className="fee-overlay" onClick={() => setModal(null)}><form className="fee-modal fee-formmodal" onSubmit={submitStructure} onClick={e => e.stopPropagation()}><button type="button" className="fee-close" onClick={() => setModal(null)}>×</button><h2>Create fee structure</h2><p>Define a fee plan for one class and academic year.</p><label>Plan name<input name="name" required maxLength={120} placeholder="e.g. Class 10 Annual Fees"/></label><label>Class<select name="classId" required defaultValue=""><option value="" disabled>Select class</option>{classes.filter(c => c.isActive).map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select></label><label>Academic year<select name="academicYearId" required defaultValue=""><option value="" disabled>Select academic year</option>{activeYears.map(y => <option key={y._id} value={y._id}>{y.name}</option>)}</select></label><label>Frequency<select name="frequency" defaultValue="annual"><option value="annual">Annual</option><option value="term">Term</option><option value="monthly">Monthly</option><option value="one_time">One time</option></select></label><label>Fee items <small>(one item per line: Fee name | Amount)</small><textarea name="items" required rows={4} placeholder={"Tuition Fee | 30000\nDevelopment Fee | 5000\nLibrary Fee | 1000"}/></label><div className="fee-modalactions"><button type="button" className="fee-btn light" onClick={() => setModal(null)}>Cancel</button><button className="fee-btn primary" disabled={saving}>{saving ? "Saving…" : "Create structure"}</button></div></form></div>}

    {modal === "invoice" && <div className="fee-overlay" onClick={() => setModal(null)}><form className="fee-modal fee-formmodal" onSubmit={submitInvoice} onClick={e => e.stopPropagation()}><button type="button" className="fee-close" onClick={() => setModal(null)}>×</button><h2>Generate fee invoice</h2><p>Choose an active student, fee plan and billing period where applicable.</p><label>Student<select name="studentId" required value={invoiceStudentId} onChange={e => { setInvoiceStudentId(e.target.value); setInvoiceFeeStructureId(""); }}><option value="" disabled>Select student</option>{students.map(s => <option key={s._id} value={s._id}>{s.name} · {s.admissionNumber} · {s.className}-{s.section}</option>)}</select></label><label>Fee structure<select name="feeStructureId" required value={invoiceFeeStructureId} onChange={e => setInvoiceFeeStructureId(e.target.value)}><option value="" disabled>Select matching fee structure</option>{availableStructures.filter(f => { const student = students.find(s => s._id === invoiceStudentId); return !invoiceStudentId || (student && String(f.classId) === String(student.classId) && String(f.academicYearId) === String(student.academicYearId)); }).map(f => <option key={f._id} value={f._id}>{f.name} · {f.className} · {f.academicYearName} · {rupee(f.totalAmount)} · {f.frequency}</option>)}</select></label>{invoiceFrequency === "monthly" && <label>Billing month<input name="billingPeriod" type="month" required defaultValue={today().slice(0, 7)}/></label>}{invoiceFrequency === "term" && <label>Billing term<select name="billingPeriod" required defaultValue="term-1"><option value="term-1">Term 1</option><option value="term-2">Term 2</option><option value="term-3">Term 3</option><option value="term-4">Term 4</option></select></label>}{(invoiceFrequency === "annual" || invoiceFrequency === "one_time") && <p className="fee-hint">{invoiceFrequency === "annual" ? "One invoice is allowed per student for this annual fee plan." : "One invoice is allowed per student for this one-time fee plan."}</p>}<label>Due date<input name="dueDate" type="date" required defaultValue={today()}/></label><div className="fee-modalactions"><button type="button" className="fee-btn light" onClick={() => setModal(null)}>Cancel</button><button className="fee-btn primary" disabled={saving || !students.length || !availableStructures.length}>{saving ? "Generating…" : "Generate invoice"}</button></div><small className="fee-hint">The server validates the student, fee plan and billing period. A student can have one invoice per month or term for recurring plans.</small></form></div>}

    {modal === "payment" && selectedInvoice && <div className="fee-overlay" onClick={() => setModal(null)}><form className="fee-modal fee-formmodal" onSubmit={submitPayment} onClick={e => e.stopPropagation()}><button type="button" className="fee-close" onClick={() => setModal(null)}>×</button><h2>Record manual payment</h2><p>{selectedInvoice.invoiceNumber} · Balance {rupee(selectedInvoice.dueAmount)}</p><label>Amount received (₹)<input name="amount" type="number" min="0.01" max={selectedInvoice.dueAmount} step="0.01" required/></label><label>Payment method<select name="paymentMethod" defaultValue="cash"><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option><option value="cheque">Cheque</option></select></label><label>Transaction / cheque reference<input name="transactionReference" maxLength={100} placeholder="Required for UPI, bank transfer and cheque"/></label><label>Payment date<input name="paidAt" type="date" required defaultValue={today()}/></label><label>Remarks<textarea name="remarks" rows={2} maxLength={500}/></label><div className="fee-modalactions"><button type="button" className="fee-btn light" onClick={() => setModal(null)}>Cancel</button><button className="fee-btn primary" disabled={saving}>{saving ? "Saving…" : "Save payment"}</button></div></form></div>}

    {selectedInvoice && !modal && <div className="fee-overlay" onClick={() => setSelectedInvoice(null)}><section className="fee-modal fee-detailmodal" onClick={e => e.stopPropagation()}><button className="fee-close" onClick={() => setSelectedInvoice(null)}>×</button><div className="fee-kicker">FEE INVOICE</div><h2>{selectedInvoice.invoiceNumber}</h2><p>{selectedInvoice.studentName} · {selectedInvoice.admissionNumber} · {selectedInvoice.className}-{selectedInvoice.section}</p>{selectedInvoice.billingPeriod && <p className="fee-period-detail">Billing period: <b>{selectedInvoice.billingPeriod.startsWith("term-") ? `Term ${selectedInvoice.billingPeriod.slice(5)}` : selectedInvoice.billingPeriod === "annual" ? "Annual" : selectedInvoice.billingPeriod === "one-time" ? "One time" : selectedInvoice.billingPeriod}</b></p>}<div className="fee-detailgrid"><span>Total amount<strong>{rupee(selectedInvoice.totalAmount)}</strong></span><span>Paid<strong>{rupee(selectedInvoice.paidAmount)}</strong></span><span>Balance<strong>{rupee(selectedInvoice.dueAmount)}</strong></span></div><div className="fee-receiptbox"><b>Fee items</b>{(selectedInvoice.items || []).map((item: AnyRecord, i: number) => <div className="fee-itemrow" key={i}><span>{item.name}</span><strong>{rupee(item.amount)}</strong></div>)}<hr/><div className="fee-itemrow"><b>Due date · {dateText(selectedInvoice.dueDate)}</b><span className={"fee-status " + (selectedInvoice.status === "paid" ? "done" : "pending")}>{selectedInvoice.status}</span></div></div><h3 className="fee-subheading">Payment history</h3>{detailPayments.map(p => <div className="fee-historyrow" key={p._id}><span><b>{p.receiptNumber}</b><small>{dateText(p.paidAt)} · {p.paymentMethod}</small></span><strong>{rupee(p.amount)}</strong></div>)}{detailPayments.length === 0 && <p className="fee-hint">No payments recorded for this invoice.</p>}<div className="fee-modalactions"><button className="fee-btn light" onClick={() => setSelectedInvoice(null)}>Close</button>{Number(selectedInvoice.dueAmount) > 0 && <button className="fee-btn primary" onClick={() => { setError(""); setModal("payment"); }}><Plus size={14}/> Record payment</button>}</div></section></div>}

    {receipt && <div className="fee-overlay" onClick={() => setReceipt(null)}><section className="fee-modal fee-receiptmodal" onClick={e => e.stopPropagation()}><button className="fee-close" onClick={() => setReceipt(null)}>×</button><div className="fee-receiptbadge"><CheckCircle2 size={25}/></div><h2>Payment receipt</h2><p>Brightenova International School · Official payment record</p><div className="fee-receiptbox"><small>RECEIPT NUMBER</small><b>{receipt.receiptNumber}</b><hr/><span>Received from</span><strong>{receipt.studentName}</strong><span>Admission number</span><strong>{receipt.admissionNumber}</strong><span>Payment method</span><strong>{receipt.paymentMethod?.replace("_", " ")}</strong>{receipt.transactionReference && <><span>Transaction reference</span><strong>{receipt.transactionReference}</strong></>}<span>Payment date</span><strong>{dateText(receipt.paidAt)}</strong><span>Amount received</span><strong className="fee-receiptamount">{rupee(receipt.amount)}</strong></div><button className="fee-btn primary fee-full" onClick={() => window.print()}><Printer size={15}/> Print receipt</button></section></div>}
  </main>;
}
function Stat({ icon, label, value, sub, color }: { icon: ReactNode; label: string; value: string; sub: string; color: string }) {
  return <div className="fee-stat"><span className={"fee-staticon " + color}>{icon}</span><div><small>{label}</small><b>{value}</b><em>{sub}</em></div></div>;
}

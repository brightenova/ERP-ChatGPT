"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowDownToLine, CalendarDays, ChartNoAxesCombined, ChevronDown, Download, GraduationCap, IndianRupee, Users, UserRoundPlus } from "lucide-react";
import "./reports.css";

const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const feeData = [4.2,5.1,4.8,6.4,5.9,7.2,6.8,5.4,7.6,6.9,8.1,7.4];
const admissionData = [18,24,21,32,28,36,31,25,42,38,46,40];
const classData = [{name:"Class 1–5",count:426,share:33},{name:"Class 6–8",count:398,share:31},{name:"Class 9–10",count:302,share:24},{name:"Class 11–12",count:158,share:12}];

export default function ReportsPage() {
 const [period,setPeriod] = useState("This academic year");
 const [report,setReport] = useState("Overview");
 const [message,setMessage] = useState("");
 const factor = period === "Last 30 days" ? .12 : period === "Last 90 days" ? .32 : period === "Last academic year" ? .88 : 1;
 const visibleMonths = period === "Last 30 days" ? [11] : period === "Last 90 days" ? [9,10,11] : months.map((_,i)=>i);
 const totalFees = feeData.reduce((sum,value)=>sum+value,0)*factor;
 const totalAdmissions = Math.round(admissionData.reduce((sum,value)=>sum+value,0)*factor);
 const formatMoney = (value:number) => "₹"+value.toFixed(1)+"L";
 const exportReport = () => {
   const rows = [["Metric","Value"],["Total students","1,284"],["Fee collection",formatMoney(totalFees)],["Admissions",String(totalAdmissions)],["Exam pass rate","91.6%"],["Period",period]];
   const csv = rows.map(row=>row.map(cell=>'"'+cell.replace(/"/g,'""')+'"').join(",")).join("\n");
   const blob = new Blob([csv],{type:"text/csv;charset=utf-8;"});
   const url = URL.createObjectURL(blob);
   const link = document.createElement("a"); link.href=url; link.download="brighton-academy-report.csv"; link.click(); URL.revokeObjectURL(url);
   setMessage("CSV report downloaded.");
 };
 return <main className="reports-page">
  <header className="reports-top"><a href="/" className="reports-back"><ArrowLeft size={16}/> Dashboard</a><span>School workspace <b>/</b> Reports & analytics</span></header>
  <section className="reports-heading"><div><div className="reports-eyebrow"><ChartNoAxesCombined size={14}/> SCHOOL INSIGHTS</div><h1>Reports & analytics</h1><p>Understand school performance across enrolment, fees and examinations.</p></div><div className="reports-actions"><label className="period-select"><CalendarDays size={15}/><select value={period} onChange={event=>setPeriod(event.target.value)}><option>This academic year</option><option>Last 30 days</option><option>Last 90 days</option><option>Last academic year</option></select><ChevronDown size={14}/></label><button className="reports-export" onClick={exportReport}><Download size={16}/> Export CSV</button></div></section>
  <section className="report-kpis">
   <div><span>Total students</span><strong>1,284</strong><small><Users size={13}/> Enrolled students</small></div>
   <div><span>Fee collection</span><strong>{formatMoney(totalFees)}</strong><small className="report-positive"><IndianRupee size={13}/> Illustrative period total</small></div>
   <div><span>New admissions</span><strong>{totalAdmissions}</strong><small><UserRoundPlus size={13}/> Applications received</small></div>
   <div><span>Exam pass rate</span><strong>91.6%</strong><small className="report-positive"><GraduationCap size={13}/> Latest published results</small></div>
  </section>
  <section className="report-tabs">{["Overview","Students","Fees","Examinations"].map(tab=><button key={tab} className={report===tab?"active":""} onClick={()=>setReport(tab)}>{tab}</button>)}</section>
  {report==="Overview"&&<div className="reports-grid">
   <section className="report-panel fee-chart-panel"><div className="report-panel-head"><div><h2>Fee collection trend</h2><p>Monthly fee collections · values shown in lakh</p></div><span className="report-legend"><i/> Collected</span></div><div className="report-chart"><div className="report-ylabels"><span>₹10L</span><span>₹7.5L</span><span>₹5L</span><span>₹2.5L</span><span>₹0</span></div><div className="report-plot"><div className="report-gridlines"><i/><i/><i/><i/><i/></div><div className="report-bars">{visibleMonths.map(index=><div className="report-bar-col" key={months[index]}><div className="report-bar" style={{height:(feeData[index]*factor*10)+"%"}}/><small>{months[index]}</small></div>)}</div></div></div></section>
   <section className="report-panel"><div className="report-panel-head"><div><h2>Student distribution</h2><p>Enrolment by class group</p></div></div><div className="class-distribution">{classData.map((item,index)=><div className="class-row" key={item.name}><div className="class-row-top"><b>{item.name}</b><span>{item.count} students · {item.share}%</span></div><div className="class-track"><i style={{width:item.share+"%"}} className={"class-fill fill-"+index}/></div></div>)}</div><div className="distribution-total"><strong>1,284</strong><span>Total enrolled</span></div></section>
   <section className="report-panel admissions-panel"><div className="report-panel-head"><div><h2>Admission enquiries</h2><p>Monthly applications received</p></div></div><div className="admission-bars">{visibleMonths.map(index=><div className="admission-col" key={months[index]}><div className="admission-bar" style={{height:(admissionData[index]*factor*2.1)+"%"}}/><small>{months[index]}</small></div>)}</div></section>
   <section className="report-panel exam-summary"><div className="report-panel-head"><div><h2>Examination summary</h2><p>Latest published examination snapshot</p></div></div><div className="pass-rate"><strong>91.6%</strong><span>Overall pass rate</span></div><div className="exam-stats"><div><b>1,102</b><small>Passed</small></div><div><b>102</b><small>Needs improvement</small></div><div><b>80</b><small>Absent / pending</small></div></div><p className="report-note">Figures are sample data for interface preview.</p></section>
  </div>}
  {report==="Students"&&<section className="report-panel report-detail"><h2>Student enrolment report</h2><p>Current student strength grouped by class range.</p><table><thead><tr><th>CLASS GROUP</th><th>STUDENTS</th><th>SHARE</th></tr></thead><tbody>{classData.map(item=><tr key={item.name}><td>{item.name}</td><td>{item.count}</td><td>{item.share}%</td></tr>)}</tbody></table></section>}
  {report==="Fees"&&<section className="report-panel report-detail"><h2>Fee collection report</h2><p>Monthly collection summary for the selected period.</p><table><thead><tr><th>MONTH</th><th>COLLECTION</th><th>PERIOD</th></tr></thead><tbody>{visibleMonths.map(index=><tr key={months[index]}><td>{months[index]}</td><td>{formatMoney(feeData[index]*factor)}</td><td>{period}</td></tr>)}</tbody></table></section>}
  {report==="Examinations"&&<section className="report-panel report-detail"><h2>Examination performance</h2><p>Latest published examination summary.</p><div className="exam-detail-grid"><div><b>91.6%</b><span>Overall pass rate</span></div><div><b>1,102</b><span>Students passed</span></div><div><b>102</b><span>Needs improvement</span></div><div><b>80</b><span>Absent / pending</span></div></div></section>}
  {message&&<div className="report-toast"><ArrowDownToLine size={15}/>{message}<button onClick={()=>setMessage("")}>Dismiss</button></div>}
  <p className="reports-disclaimer">Illustrative sample data only. Live analytics, role-based access and scheduled reports require backend integration.</p>
 </main>;
}

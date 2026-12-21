import Link from "next/link";

export default function AccessDeniedPage() {
  return (
    <main style={{ maxWidth: 640, margin: "12vh auto", padding: 32, textAlign: "center" }}>
      <p style={{ color: "#64748b", fontSize: 13, fontWeight: 700, letterSpacing: "0.12em" }}>ACCESS RESTRICTED</p>
      <h1 style={{ margin: "12px 0", fontSize: 30 }}>You don’t have permission to view this page.</h1>
      <p style={{ color: "#64748b", lineHeight: 1.6 }}>Your school account does not currently have access to this module. Contact your school administrator if you believe this is incorrect.</p>
      <Link href="/" style={{ display: "inline-block", marginTop: 20, padding: "10px 18px", borderRadius: 8, background: "#172554", color: "#fff", textDecoration: "none" }}>Return to dashboard</Link>
    </main>
  );
}

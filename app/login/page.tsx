"use client";

import { FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { LockKeyhole, GraduationCap, LoaderCircle } from "lucide-react";
import "./login.css";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (result?.error) {
        setError("The email or password is incorrect, or this account is inactive.");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-brand-panel">
        <div className="login-brand">
          <span className="login-brand-icon"><GraduationCap size={25} /></span>
          <span><strong>Brighton Academy</strong><small>School ERP</small></span>
        </div>
        <div className="login-brand-copy">
          <span className="login-eyebrow">SCHOOL ADMINISTRATION</span>
          <h1>Everything your school needs, in one place.</h1>
          <p>A secure workspace for managing students, admissions, results, fees and school operations.</p>
        </div>
        <div className="login-brand-footer">Private access for authorised school staff.</div>
      </section>
      <section className="login-form-panel">
        <div className="login-form-wrap">
          <div className="login-mobile-brand"><GraduationCap size={25} /> Brighton Academy</div>
          <span className="login-lock"><LockKeyhole size={20} /></span>
          <p className="login-eyebrow">WELCOME BACK</p>
          <h2>Sign in to your account</h2>
          <p className="login-description">Use the school account provided by your administrator.</p>
          <form onSubmit={handleSubmit}>
            <label htmlFor="email">Email address</label>
            <input id="email" type="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@school.edu" />
            <label htmlFor="password">Password</label>
            <input id="password" type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" />
            {error && <p className="login-error" role="alert">{error}</p>}
            <button type="submit" disabled={busy}>{busy ? <><LoaderCircle size={17} className="login-spinner" /> Signing in…</> : "Sign in securely"}</button>
          </form>
          <p className="login-help">Having trouble accessing your account? Contact your school administrator.</p>
        </div>
        <div className="login-copyright">© {new Date().getFullYear()} Brighton Academy</div>
      </section>
    </main>
  );
}

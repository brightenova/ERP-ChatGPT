"use client";

import { FormEvent, useState } from "react";
import "../../login/login.css";
import { signOut } from "next-auth/react";
import { KeyRound, LoaderCircle, ShieldCheck } from "lucide-react";

export default function AccountPasswordPage(){
 const [currentPassword,setCurrentPassword]=useState("");
 const [newPassword,setNewPassword]=useState("");
 const [confirmPassword,setConfirmPassword]=useState("");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setError("");
  if(newPassword.length<12){setError("Your new password must contain at least 12 characters.");return;}
  if(newPassword!==confirmPassword){setError("The new passwords do not match.");return;}
  setBusy(true);
  try{
   const response=await fetch("/api/account/password",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({currentPassword,newPassword})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"Unable to change password.");
   await signOut({callbackUrl:"/login"});
  }catch(e){setError(e instanceof Error?e.message:"Unable to change password.");setBusy(false);}
 }
 return <main className="login-shell"><section className="login-brand-panel"><div className="login-brand"><span className="login-brand-icon"><ShieldCheck size={25}/></span><span><strong>Brightenova International School</strong><small>School ERP</small></span></div><div className="login-brand-copy"><span className="login-eyebrow">ACCOUNT SECURITY</span><h1>Protect your school workspace.</h1><p>Set a private password before continuing to the school ERP.</p></div><div className="login-brand-footer">Secure access for authorised school staff.</div></section><section className="login-form-panel"><div className="login-form-wrap"><span className="login-lock"><KeyRound size={20}/></span><p className="login-eyebrow">PASSWORD UPDATE REQUIRED</p><h2>Change your password</h2><p className="login-description">Your administrator provided a temporary password. Choose a new password to continue.</p><form onSubmit={submit}><label htmlFor="currentPassword">Current temporary password</label><input id="currentPassword" type="password" autoComplete="current-password" required maxLength={128} value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)}/><label htmlFor="newPassword">New password</label><input id="newPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="At least 12 characters"/><label htmlFor="confirmPassword">Confirm new password</label><input id="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/>{error&&<p className="login-error" role="alert">{error}</p>}<button type="submit" disabled={busy}>{busy?<><LoaderCircle size={17} className="login-spinner"/> Updating…</>:"Update password securely"}</button></form><p className="login-help">After the password is changed, you will be signed out. Sign in again with your new password.</p></div><div className="login-copyright">© {new Date().getFullYear()} Brightenova International School</div></section></main>;
}

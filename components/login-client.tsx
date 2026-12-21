"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { fetchWithWorkspaceRole, restoreLegacyAnonymousStudentSession } from "@/lib/supabase/workspace-auth";

const ADMIN_EMAIL = "piyushkumaryadav2027@gmail.com";
const SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL
    && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
);

type Role = "student" | "admin";

export default function LoginClient({ initialRole = "student" }: { initialRole?: Role }) {
  const router = useRouter();
  const studentSupabase = useMemo(
    () => SUPABASE_CONFIGURED ? createSupabaseBrowserClient("student") : null,
    [],
  );
  const adminSupabase = useMemo(
    () => SUPABASE_CONFIGURED ? createSupabaseBrowserClient("admin") : null,
    [],
  );
  const [role, setRole] = useState<Role>(initialRole);
  const [studentName, setStudentName] = useState("");
  const [password, setPassword] = useState("");
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!studentSupabase || !adminSupabase) return;
    const name = studentName.trim();
    if (!name || name.length > 80) {
      setError("Enter a name between 1 and 80 characters.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      await restoreLegacyAnonymousStudentSession(studentSupabase, adminSupabase);
      const { data: { session }, error: sessionError } = await studentSupabase.auth.getSession();
      if (sessionError) throw sessionError;
      const user = session?.user ?? null;

      if (user?.is_anonymous) {
        const { error: updateError } = await studentSupabase.auth.updateUser({
          data: { display_name: name },
        });
        if (updateError) throw updateError;
      } else {
        if (user) {
          const { error: signOutError } = await studentSupabase.auth.signOut({ scope: "local" });
          if (signOutError) throw signOutError;
        }
        const { error: signInError } = await studentSupabase.auth.signInAnonymously({
          options: { data: { display_name: name } },
        });
        if (signInError) throw signInError;
      }

      router.replace("/student");
    } catch (authError) {
      const message = authError instanceof Error ? authError.message : "";
      if (/anonymous.{0,40}(disabled|not enabled)|(?:disabled|not enabled).{0,40}anonymous/i.test(message)) {
        setError("Student sign-in is disabled in Supabase. In your Supabase Dashboard, open Authentication → Sign In / Providers, enable Anonymous Sign-Ins, save, and try again.");
      } else {
        setError(authError instanceof Error
          ? `Could not create the student session: ${authError.message}`
          : "Could not create the student session. Check Supabase anonymous sign-in settings.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function verifyAdminSession() {
    const response = await fetchWithWorkspaceRole("admin", "/api/v1/rag/session", { cache: "no-store" });
    const body = await response.json() as { detail?: unknown; is_admin?: unknown };
    if (!response.ok || body.is_admin !== true) {
      await adminSupabase?.auth.signOut({ scope: "local" });
      throw new Error(typeof body.detail === "string"
        ? body.detail
        : "This account is not authorized as a College Finder admin.");
    }
    router.replace("/admin");
  }

  async function handleAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!adminSupabase) return;
    if (creatingAdmin && password.length < 12) {
      setError("For account creation, choose a unique password with at least 12 characters.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");

    try {
      if (creatingAdmin) {
        const { data, error: signUpError } = await adminSupabase.auth.signUp({
          email: ADMIN_EMAIL,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/login?role=admin`,
            data: { display_name: "College Finder Admin" },
          },
        });
        if (signUpError) throw signUpError;
        setPassword("");
        if (!data.session) {
          setNotice("Check the admin email inbox, confirm the account, then return here to sign in.");
          return;
        }
      } else {
        const { error: signInError } = await adminSupabase.auth.signInWithPassword({
          email: ADMIN_EMAIL,
          password,
        });
        if (signInError) throw signInError;
        setPassword("");
      }
      await verifyAdminSession();
    } catch (authError) {
      setError(authError instanceof Error
        ? authError.message
        : "Admin authentication failed. Check the Supabase Auth configuration.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-page">
    <header className="auth-topbar">
      <Link className="brand" href="/" aria-label="College Finder home"><span className="brand-mark">✳</span><span className="brand-name">College Finder</span></Link>
      <Link className="auth-back-link" href="/">Back to College Finder</Link>
    </header>
    <section className="auth-shell">
      <p className="eyebrow">WELCOME TO COLLEGE FINDER</p>
      <h1>Choose how to <em>continue.</em></h1>
      <p className="auth-intro">Students can start with just a name. Admin access is limited to the authorized College Finder account.</p>
      <div className="auth-role-grid" role="group" aria-label="Choose account type">
        <button type="button" className={role === "student" ? "auth-role active" : "auth-role"} onClick={() => { setRole("student"); setError(""); setNotice(""); }}>
          <strong>Student</strong><span>Continue with your name</span>
        </button>
        <button type="button" className={role === "admin" ? "auth-role active" : "auth-role"} onClick={() => { setRole("admin"); setError(""); setNotice(""); }}>
          <strong>Admin</strong><span>Sign in to manage College Finder</span>
        </button>
      </div>
      {!SUPABASE_CONFIGURED ? <p className="auth-error" role="alert">Add the Supabase project URL and publishable key to the root <code>.env.local</code>, then restart Next.js.</p> : <>
        {role === "student" ? <form className="auth-form" onSubmit={handleStudent}>
          <label>Your name<input autoComplete="name" maxLength={80} value={studentName} onChange={event => setStudentName(event.target.value)} placeholder="e.g. Piyush" required /></label>
          <p className="auth-hint">This creates a temporary student account on this browser. It has no password or account recovery; signing out or clearing browser data removes access to this account.</p>
          <button className="button button-dark" type="submit" disabled={busy}>{busy ? "Starting…" : "Continue as student"}<span>↗</span></button>
        </form> : <form className="auth-form" onSubmit={handleAdmin}>
          <label>Authorized admin email<input type="email" value={ADMIN_EMAIL} readOnly /></label>
          <label>Password<input type="password" autoComplete={creatingAdmin ? "new-password" : "current-password"} minLength={creatingAdmin ? 12 : 8} value={password} onChange={event => setPassword(event.target.value)} required /></label>
          <p className="auth-hint">Use a unique password of at least 12 characters when creating the account. Supabase Auth handles it; this project never stores it.</p>
          <button className="button button-dark" type="submit" disabled={busy}>{busy ? "Please wait…" : creatingAdmin ? "Create admin account" : "Sign in as admin"}<span>↗</span></button>
          <button className="auth-secondary" type="button" onClick={() => { setCreatingAdmin(current => !current); setPassword(""); setError(""); setNotice(""); }}>
            {creatingAdmin ? "Already registered? Sign in" : "First time? Create admin account"}
          </button>
        </form>}
      </>}
      {notice && <p className="auth-notice" role="status">{notice}</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}
    </section>
  </main>;
}

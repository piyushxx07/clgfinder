"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bot, ClipboardList, GraduationCap, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import HomeClient from "@/components/home-client";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { fetchWithWorkspaceRole, restoreLegacyAnonymousStudentSession } from "@/lib/supabase/workspace-auth";

const SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL
    && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
);

type StudentView = "assistant" | "finder" | "inquiries";

function getStudentViewFromHash(hash: string): StudentView {
  if (hash === "#assistant") return "assistant";
  if (hash === "#my-inquiries") return "inquiries";
  return "finder";
}

export default function StudentWorkspaceGate() {
  const router = useRouter();
  const supabase = useMemo(
    () => SUPABASE_CONFIGURED ? createSupabaseBrowserClient("student") : null,
    [],
  );
  const legacySupabase = useMemo(
    () => SUPABASE_CONFIGURED ? createSupabaseBrowserClient("admin") : null,
    [],
  );
  const [checking, setChecking] = useState(true);
  const [activeView, setActiveView] = useState<StudentView>("finder");
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const syncViewWithHash = () => setActiveView(getStudentViewFromHash(window.location.hash));
    syncViewWithHash();
    window.addEventListener("hashchange", syncViewWithHash);
    return () => window.removeEventListener("hashchange", syncViewWithHash);
  }, []);

  useEffect(() => {
    let active = true;
    if (!supabase || !legacySupabase) return () => { active = false; };
    const client = supabase;
    const legacyClient = legacySupabase;

    async function verifyStudent() {
      try {
        await restoreLegacyAnonymousStudentSession(client, legacyClient);
        const { data: { session }, error: sessionError } = await client.auth.getSession();
        if (sessionError) throw sessionError;
        if (!session) {
          router.replace("/login?role=student");
          return;
        }
        if (session.user.is_anonymous !== true) {
          const response = await fetchWithWorkspaceRole("student", "/api/v1/rag/session", { cache: "no-store" });
          const data = await response.json() as { is_admin?: unknown };
          if (response.ok && data.is_admin === true) {
            router.replace("/admin");
          } else {
            router.replace("/login?role=student");
          }
          return;
        }
        if (active) setChecking(false);
      } catch (verificationError) {
        if (active) {
          setError(verificationError instanceof Error
            ? verificationError.message
            : "Could not verify your student session.");
          setChecking(false);
        }
      }
    }

    void verifyStudent();
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" && !session) router.replace("/");
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [legacySupabase, router, supabase]);

  async function signOutStudent() {
    if (!supabase) return;
    setBusy(true);
    setActionError("");
    try {
      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
      if (signOutError) throw signOutError;
      router.replace("/");
    } catch (signOutError) {
      setActionError(signOutError instanceof Error ? signOutError.message : "Could not sign out.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteStudentAccount() {
    if (!supabase) return;
    const confirmed = window.confirm(
      "Permanently delete your student account, saved conversation memory, approved college interest requests, and any remaining private PDFs and indexed passages? This cannot be undone.",
    );
    if (!confirmed) return;

    setBusy(true);
    setActionError("");
    try {
      const response = await fetchWithWorkspaceRole("student", "/api/v1/rag/account", { method: "DELETE" });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { detail?: unknown };
        throw new Error(typeof body.detail === "string" ? body.detail : "The account could not be deleted.");
      }
      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
      if (signOutError) throw new Error(`Account deleted, but this browser session could not be cleared: ${signOutError.message}`);
      router.replace("/");
    } catch (deleteError) {
      setActionError(deleteError instanceof Error ? deleteError.message : "Could not connect to the account deletion service.");
    } finally {
      setBusy(false);
    }
  }

  function navigateToView(view: StudentView) {
    const hash = view === "assistant"
      ? "#assistant"
      : view === "inquiries"
        ? "#my-inquiries"
        : "#finder";
    setActiveView(view);
    if (window.location.hash !== hash) window.location.hash = hash;
  }

  if (!supabase) return <main className="student-workspace-state">
    <p role="alert">Student access is not configured. Add the Supabase project URL and publishable key, then try again.</p>
    <Link className="button button-dark" href="/login?role=student">Return to student sign in</Link>
  </main>;
  if (checking) return <main className="student-workspace-state" role="status">Checking your student session…</main>;
  if (error) return <main className="student-workspace-state">
    <p role="alert">{error}</p>
    <Link className="button button-dark" href="/login?role=student">Return to student sign in</Link>
  </main>;
  return <main className="student-workspace dashboard-layout">
    <aside className="dashboard-sidebar">
      <Link className="dashboard-brand" href="/" aria-label="College Finder home">
        <span className="dashboard-brand-mark" aria-hidden="true"><GraduationCap size={24} strokeWidth={1.8} /></span>
        <span className="brand-name">College Finder</span>
      </Link>
      <p className="dashboard-nav-label">GENERAL MENU</p>
      <nav className="dashboard-nav" aria-label="Student workspace">
        <a className={activeView === "assistant" ? "active" : ""} href="#assistant" aria-current={activeView === "assistant" ? "page" : undefined} onClick={() => navigateToView("assistant")}>
          <span aria-hidden="true"><Bot size={16} /></span><span className="dashboard-nav-text">AI Assistant</span>
        </a>
        <a className={activeView === "finder" ? "active" : ""} href="#finder" aria-current={activeView === "finder" ? "page" : undefined} onClick={() => navigateToView("finder")}>
          <span aria-hidden="true"><Search size={16} /></span><span className="dashboard-nav-text">College Finder</span>
        </a>
      </nav>
      <p className="dashboard-nav-label dashboard-nav-label-spaced">YOUR JOURNEY</p>
      <nav className="dashboard-nav" aria-label="College search">
        <a className={activeView === "inquiries" ? "active" : ""} href="#my-inquiries" aria-current={activeView === "inquiries" ? "page" : undefined} onClick={() => navigateToView("inquiries")}>
          <span aria-hidden="true"><ClipboardList size={16} /></span><span className="dashboard-nav-text">College inquiries</span>
        </a>
      </nav>
    </aside>
    <div className="dashboard-main">
      <header className="dashboard-topbar">
        <div className="dashboard-greeting">
          <strong>{activeView === "assistant" ? "AI Assistant" : activeView === "inquiries" ? "College inquiries" : "College Finder"}</strong>
          <span>{activeView === "assistant" ? "Ask questions and explore college options." : activeView === "inquiries" ? "Track the requests you have sent." : "Build a shortlist one step at a time."}</span>
        </div>
        <div className="dashboard-account">
          <span className="dashboard-role-badge">S</span>
          <span className="dashboard-account-name">Student</span>
          <nav className="student-account-nav" aria-label="Student account">
            <button type="button" onClick={() => void signOutStudent()} disabled={busy}>Sign out</button>
            <button className="student-delete-account" type="button" onClick={() => void deleteStudentAccount()} disabled={busy}>Delete account</button>
          </nav>
        </div>
      </header>
      <section className="dashboard-panel">
        {actionError && <p className="student-action-error" role="alert">{actionError}</p>}
        <HomeClient activeView={activeView} />
      </section>
    </div>
  </main>;
}

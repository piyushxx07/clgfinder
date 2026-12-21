"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { useRouter } from "next/navigation";
import AdminInterestInbox from "@/components/admin-interest-inbox";
import RagLibrary from "@/components/rag-library";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { fetchWithWorkspaceRole } from "@/lib/supabase/workspace-auth";

const SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL
    && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
);

type AdminView = "dashboard" | "inquiries" | "documents";

function getAdminViewFromHash(hash: string): AdminView {
  if (hash === "#interest-requests") return "inquiries";
  if (hash === "#knowledge-library") return "documents";
  return "dashboard";
}

export default function AdminConsole() {
  const router = useRouter();
  const supabase = useMemo(
    () => SUPABASE_CONFIGURED ? createSupabaseBrowserClient("admin") : null,
    [],
  );
  const [agentName, setAgentName] = useState("");
  const [inquiryCount, setInquiryCount] = useState<number | null>(null);
  const [officialPdfCount, setOfficialPdfCount] = useState<number | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeView, setActiveView] = useState<AdminView>("dashboard");
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const syncViewWithHash = () => setActiveView(getAdminViewFromHash(window.location.hash));
    syncViewWithHash();
    window.addEventListener("hashchange", syncViewWithHash);
    return () => window.removeEventListener("hashchange", syncViewWithHash);
  }, []);

  function navigateToView(view: AdminView) {
    const hash = view === "inquiries"
      ? "#interest-requests"
      : view === "documents"
        ? "#knowledge-library"
        : "#dashboard";
    setActiveView(view);
    if (window.location.hash !== hash) window.location.hash = hash;
  }

  useEffect(() => {
    let active = true;
    async function checkAdmin() {
      if (!supabase) {
        router.replace("/login?role=admin");
        return;
      }
      try {
        const sessionResponse = await fetchWithWorkspaceRole("admin", "/api/v1/rag/session", { cache: "no-store" });
        if (sessionResponse.status === 401) {
          router.replace("/login?role=admin");
          return;
        }
        const sessionData = await sessionResponse.json() as { detail?: unknown; is_admin?: unknown };
        if (!sessionResponse.ok) {
          throw new Error(typeof sessionData.detail === "string" ? sessionData.detail : "Could not verify admin permissions.");
        }
        if (sessionData.is_admin !== true) {
          router.replace("/");
          return;
        }

        const settingsResponse = await fetchWithWorkspaceRole("admin", "/api/v1/rag/settings", { cache: "no-store" });
        const settingsData = await settingsResponse.json() as { detail?: unknown; agent_name?: unknown };
        if (!settingsResponse.ok || typeof settingsData.agent_name !== "string") {
          throw new Error(typeof settingsData.detail === "string" ? settingsData.detail : "Could not load assistant settings.");
        }
        if (active) {
          setAgentName(settingsData.agent_name);
          setAuthorized(true);
        }
      } catch (checkError) {
        if (active) setError(checkError instanceof Error ? checkError.message : "Could not verify this admin session.");
      }
    }
    void checkAdmin();
    return () => { active = false; };
  }, [router, supabase]);

  async function saveAgentName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = agentName.trim();
    if (!name || name.length > 40) {
      setError("Enter an assistant name between 1 and 40 characters.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetchWithWorkspaceRole("admin", "/api/v1/rag/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent_name: name }),
      });
      const data = await response.json() as { detail?: unknown; agent_name?: unknown };
      if (!response.ok || typeof data.agent_name !== "string") {
        throw new Error(typeof data.detail === "string" ? data.detail : "Could not save the assistant name.");
      }
      setAgentName(data.agent_name);
      setNotice("Assistant name saved. It will appear in chat and new voice sessions.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the assistant name.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!supabase) return;
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) {
      setError(signOutError.message);
      return;
    }
    router.replace("/");
  }

  if (!authorized) {
    return <main className="admin-page"><p role={error ? "alert" : "status"}>{error || "Verifying admin access…"}</p></main>;
  }

  const formattedInquiryCount = inquiryCount === null
    ? "—"
    : new Intl.NumberFormat("en-IN").format(inquiryCount);
  const formattedOfficialPdfCount = officialPdfCount === null
    ? "—"
    : new Intl.NumberFormat("en-IN").format(officialPdfCount);

  return <main className={`admin-page dashboard-layout${sidebarCollapsed ? " dashboard-collapsed" : ""}`}>
    <aside className="dashboard-sidebar" id="admin-sidebar">
      <Link className="dashboard-brand" href="/" aria-label="College Finder home">
        <span className="dashboard-brand-mark" aria-hidden="true"><GraduationCap size={24} strokeWidth={1.8} /></span>
        <span className="brand-name">College Finder</span>
      </Link>
      <p className="dashboard-nav-label">GENERAL MENU</p>
      <nav className="dashboard-nav" aria-label="Admin workspace navigation">
        <a className={activeView === "dashboard" ? "active" : ""} href="#dashboard" aria-current={activeView === "dashboard" ? "page" : undefined} aria-label="Dashboard" title="Dashboard" onClick={() => navigateToView("dashboard")}>
          <span aria-hidden="true">▦</span><span className="dashboard-nav-text">Dashboard</span>
        </a>
        <a className={activeView === "inquiries" ? "active" : ""} href="#interest-requests" aria-current={activeView === "inquiries" ? "page" : undefined} aria-label="Inquiries" title="Inquiries" onClick={() => navigateToView("inquiries")}>
          <span aria-hidden="true">♧</span><span className="dashboard-nav-text">Inquiries</span>
        </a>
      </nav>
      <p className="dashboard-nav-label dashboard-nav-label-spaced">AI SETTINGS</p>
      <nav className="dashboard-nav" aria-label="AI settings navigation">
        <a className={activeView === "documents" ? "active" : ""} href="#knowledge-library" aria-current={activeView === "documents" ? "page" : undefined} aria-label="Manage official college PDFs" title="Manage official college PDFs" onClick={() => navigateToView("documents")}>
          <span aria-hidden="true">▤</span><span className="dashboard-nav-text">Manage official college PDFs</span>
        </a>
      </nav>
      <button
        className="dashboard-sidebar-toggle"
        type="button"
        aria-controls="admin-sidebar"
        aria-expanded={!sidebarCollapsed}
        aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        onClick={() => setSidebarCollapsed(collapsed => !collapsed)}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="m12.5 4.5-5.5 5.5 5.5 5.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
        </svg>
        <span className="dashboard-toggle-text">{sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}</span>
      </button>
    </aside>
    <div className="dashboard-main">
      <header className="dashboard-topbar">
        <div className="dashboard-greeting">
          <strong>{activeView === "inquiries" ? "Student inquiries" : activeView === "documents" ? "Official college PDFs" : "Admin dashboard"}</strong>
          <span>{activeView === "inquiries" ? "Review student requests." : activeView === "documents" ? "Manage documents for the student assistant." : "Manage the student-facing assistant."}</span>
        </div>
        <div className="dashboard-account">
          <span className="dashboard-role-badge">A</span>
          <span className="dashboard-account-name">Administrator</span>
          <button className="auth-back-link" type="button" onClick={() => void signOut()}>Sign out</button>
        </div>
      </header>
      <section className="admin-shell dashboard-panel">
      {activeView === "dashboard" && <>
      <div id="dashboard" className="admin-welcome">
        <p className="eyebrow">COLLEGE FINDER ADMIN</p>
        <h1>Your admin <em>workspace.</em></h1>
        <p className="auth-intro">Manage the student-facing assistant, track college inquiries, and publish official college information.</p>
      </div>
      <section className="admin-overview-stats" aria-label="Workspace overview">
        <article className="admin-stat-card admin-stat-assistant">
          <div>
            <p className="admin-stat-label">AI assistant</p>
            <strong className="admin-stat-name">{agentName}</strong>
            <p className="admin-stat-description">Name shown to students</p>
          </div>
          <span className="admin-stat-icon" aria-hidden="true">✳</span>
        </article>
        <article className="admin-stat-card admin-stat-inquiries">
          <div>
            <p className="admin-stat-label">Student inquiries</p>
            <p className="admin-stat-description">Latest requests in the inbox</p>
          </div>
          <span className="admin-stat-circle" role="img" aria-label={`${formattedInquiryCount} student inquiries`}>
            {formattedInquiryCount}
          </span>
        </article>
        <article className="admin-stat-card">
          <div>
            <p className="admin-stat-label">PDFs indexed</p>
            <strong className="admin-stat-name">{formattedOfficialPdfCount}</strong>
            <p className="admin-stat-description">Official shared documents</p>
          </div>
          <span className="admin-stat-icon admin-stat-pdf-icon" aria-hidden="true">▤</span>
        </article>
      </section>
      <form id="assistant-name-setting" className="admin-settings" onSubmit={saveAgentName}>
        <div className="admin-settings-copy">
          <p className="eyebrow">DASHBOARD</p>
          <h2>Assistant name</h2>
          <p>Choose the name students will see and hear in text and voice conversations.</p>
        </div>
        <label>Displayed name<input value={agentName} onChange={event => setAgentName(event.target.value)} maxLength={40} required /></label>
        <button className="button button-dark" type="submit" disabled={busy}>{busy ? "Saving…" : "Save assistant name"}<span>↗</span></button>
        {notice && <p className="auth-notice" role="status">{notice}</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}
      </form>
      </>}
      {activeView === "inquiries" && <>
        <div className="admin-welcome">
          <p className="eyebrow">INQUIRIES</p>
          <h1>Student inquiries</h1>
          <p className="auth-intro">Review college requests students chose to send to the College Finder team.</p>
        </div>
      </>}
      {activeView === "documents" && <>
        <div className="admin-welcome">
          <p className="eyebrow">AI SETTINGS</p>
          <h1>Official college PDFs</h1>
          <p className="auth-intro">Publish source-backed documents for the student-facing assistant.</p>
        </div>
      </>}
      <div hidden={activeView !== "inquiries"}>
        <AdminInterestInbox onCountChange={setInquiryCount} />
      </div>
      <div hidden={activeView !== "documents"}>
        <RagLibrary
          adminOnly
          agentName={agentName || "Priya"}
          onDocumentCountChange={setOfficialPdfCount}
        />
      </div>
      </section>
    </div>
  </main>;
}

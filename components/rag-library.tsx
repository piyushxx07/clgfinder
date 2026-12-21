"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { FileText, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { fetchWithWorkspaceRole } from "@/lib/supabase/workspace-auth";

const SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL
    && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
);

type RagDocument = {
  id: string;
  title: string;
  scope: "shared" | "private";
  college_id: string | null;
  academic_year: string;
  source_url: string | null;
  page_count: number;
  chunk_count: number;
  status: "ready" | "deleting" | "failed";
};

type ApiError = { detail?: unknown };

async function responseError(response: Response, fallback: string) {
  const body = await response.json().catch(() => ({})) as ApiError;
  return typeof body.detail === "string" ? body.detail : fallback;
}

function formatFileSize(size: number) {
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export default function RagLibrary({
  adminOnly = false,
  agentName = "Priya",
  onDocumentCountChange,
}: {
  adminOnly?: boolean;
  agentName?: string;
  onDocumentCountChange?: (count: number) => void;
}) {
  const router = useRouter();
  const workspaceRole = adminOnly ? "admin" : "student";
  const supabase = useMemo(
    () => SUPABASE_CONFIGURED ? createSupabaseBrowserClient(workspaceRole) : null,
    [workspaceRole],
  );
  const [signedInEmail, setSignedInEmail] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState<"shared" | "private">(adminOnly ? "shared" : "private");
  const [academicYear, setAcademicYear] = useState("");
  const [collegeId, setCollegeId] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadLibrary = useCallback(async () => {
    if (!supabase) return;
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) {
        setError("Could not verify the sign-in session. Please sign in again.");
        return;
      }
      if (!user) {
        setSignedInEmail("");
        setIsAdmin(false);
        setDocuments([]);
        if (adminOnly) router.replace("/login?role=admin");
        return;
      }

      const displayName = user.user_metadata?.display_name;
      setSignedInEmail(user.email || (typeof displayName === "string" ? displayName : "Student"));
      const [sessionResponse, documentsResponse] = await Promise.all([
        fetchWithWorkspaceRole(workspaceRole, "/api/v1/rag/session", { cache: "no-store" }),
        fetchWithWorkspaceRole(workspaceRole, "/api/v1/rag/documents", { cache: "no-store" }),
      ]);
      if (!sessionResponse.ok) {
        setError(await responseError(sessionResponse, "Could not load your account permissions."));
        return;
      }
      const sessionData = await sessionResponse.json() as { is_admin?: unknown };
      const isAdmin = sessionData.is_admin === true;
      setIsAdmin(isAdmin);
      if (adminOnly && !isAdmin) {
        router.replace("/");
        return;
      }
      if (!documentsResponse.ok) {
        setError(await responseError(documentsResponse, "Could not load the document library."));
        return;
      }

      const documentsData = await documentsResponse.json() as { documents?: unknown };
      const availableDocuments = Array.isArray(documentsData.documents) ? documentsData.documents as RagDocument[] : [];
      const visibleDocuments = adminOnly
        ? availableDocuments.filter(document => document.scope === "shared")
        : availableDocuments;
      setDocuments(visibleDocuments);
      if (adminOnly) {
        onDocumentCountChange?.(visibleDocuments.filter(document => document.status === "ready").length);
      }
      setError("");
    } catch {
      setError("Could not connect to the document service. Check that FastAPI and Supabase are available.");
    }
  }, [adminOnly, onDocumentCountChange, router, supabase, workspaceRole]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const refresh = async () => {
      if (active) await loadLibrary();
    };
    void refresh();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setSignedInEmail("");
        setIsAdmin(false);
        setDocuments([]);
      } else {
        window.setTimeout(() => void refresh(), 0);
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadLibrary, supabase]);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError("Choose a PDF before uploading.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("PDF exceeds the 10 MB upload limit.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const body = new FormData();
    body.set("file", file);
    body.set("title", title.trim());
    body.set("scope", adminOnly ? "shared" : isAdmin ? scope : "private");
    body.set("academic_year", academicYear.trim());
    body.set("college_id", collegeId.trim());
    body.set("source_url", sourceUrl.trim());
    let response: Response;
    try {
      response = await fetchWithWorkspaceRole(workspaceRole, "/api/v1/rag/documents", { method: "POST", body });
    } catch {
      setBusy(false);
      setError("Could not connect to the PDF service. Check that FastAPI is running.");
      return;
    }
    setBusy(false);
    if (!response.ok) {
      setError(await responseError(response, "The PDF could not be indexed."));
      return;
    }
    setNotice(`PDF uploaded and indexed. Ask ${agentName} a question to retrieve its passages.`);
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setTitle("");
    setAcademicYear("");
    setCollegeId("");
    setSourceUrl("");
    await loadLibrary();
  }

  async function handleDelete(documentId: string) {
    setBusy(true);
    setError("");
    setNotice("");
    let response: Response;
    try {
      response = await fetchWithWorkspaceRole(workspaceRole, `/api/v1/rag/documents/${encodeURIComponent(documentId)}`, {
        method: "DELETE",
      });
    } catch {
      setBusy(false);
      setError("Could not connect to the document service.");
      return;
    }
    setBusy(false);
    if (!response.ok) {
      setError(await responseError(response, "The document could not be removed."));
      await loadLibrary();
      return;
    }
    setNotice("Document and its searchable passages were removed.");
    await loadLibrary();
  }

  return <section className={adminOnly ? "rag-library rag-library-admin" : "rag-library"} aria-labelledby="rag-library-title">
    <div className="rag-library-heading">
      <div>
        <p className="eyebrow">PDF KNOWLEDGE LIBRARY</p>
        <h3 id="rag-library-title">{adminOnly ? "Manage official college PDFs" : "Ask from your college documents"}</h3>
      </div>
    </div>
    {!SUPABASE_CONFIGURED ? <p className="rag-library-note">
      Add the Supabase project URL and publishable key to the root <code>.env.local</code>, then restart Next.js. The secret key belongs only in <code>backend\.env.local</code>.
    </p> : signedInEmail ? <>
      <div className="rag-account-row">
        <span>Signed in as <strong>{signedInEmail}</strong>{isAdmin ? " · Admin" : ""}</span>
      </div>
      {isAdmin ? <form className="rag-upload-form" onSubmit={handleUpload}>
        <label className={`rag-file-picker${file ? " has-file" : ""}`}>
          <input ref={fileInputRef} className="rag-file-input" type="file" accept="application/pdf,.pdf" aria-label="PDF file" onChange={event => {
            const nextFile = event.target.files?.[0] || null;
            setFile(nextFile);
            if (nextFile && !title) setTitle(nextFile.name.replace(/\.pdf$/i, ""));
          }} required />
          <span className="rag-file-icon" aria-hidden="true">
            {file ? <FileText size={22} strokeWidth={1.8} /> : <Upload size={22} strokeWidth={1.8} />}
          </span>
          <span className="rag-file-copy">
            <strong>{file?.name || "Choose a PDF document"}</strong>
            <span>{file ? formatFileSize(file.size) : "PDF only · Maximum 10 MB"}</span>
          </span>
          <span className="rag-file-browse">{file ? "Change file" : "Browse files"}</span>
        </label>
        <label>Document title<input value={title} onChange={event => setTitle(event.target.value)} maxLength={150} required /></label>
        <label>Academic year<input value={academicYear} onChange={event => setAcademicYear(event.target.value)} placeholder="e.g. 2025-26" maxLength={30} required /></label>
        <label>College ID (optional)<input value={collegeId} onChange={event => setCollegeId(event.target.value)} placeholder="Match a catalog ID" maxLength={100} /></label>
        <label>Official source URL (optional)<input type="url" value={sourceUrl} onChange={event => setSourceUrl(event.target.value)} placeholder="https://college.edu/official-document" maxLength={500} /></label>
        {adminOnly ? <p className="rag-library-note">This official college document will be available to all students after indexing.</p> : <label>Document access<select value={scope} onChange={event => setScope(event.target.value as "shared" | "private")}><option value="private">Private to my account</option><option value="shared">Shared with all students</option></select></label>}
        <button className="button button-dark" type="submit" disabled={busy}>{busy ? "Indexing PDF…" : "Upload and index PDF"}</button>
      </form> : <p className="rag-library-note">College PDFs are managed by College Finder admins. You can ask questions about the available documents below.</p>}
      <div className="rag-documents-list">
        <h4>Available documents</h4>
        {documents.length === 0 ? <p>{adminOnly ? "No official college PDFs are indexed yet." : "No shared or personal PDFs are indexed yet."}</p> : documents.map(document => <article className="rag-document" key={document.id}>
          <div><strong>{document.title}</strong><span>{document.scope === "shared" ? "Shared" : "Private"} · {document.academic_year} · {document.page_count} pages · {document.chunk_count} passages{document.college_id ? ` · ${document.college_id}` : ""}</span></div>
          <button type="button" onClick={() => void handleDelete(document.id)} disabled={busy}>{document.status === "deleting" ? "Retry removal" : "Remove"}</button>
        </article>)}
      </div>
    </> : <>
      <p className="rag-library-note">Continue as a student to upload a private PDF, or sign in as an admin to publish official college documents for everyone.</p>
      <Link className="button button-dark" href="/login">Log in or sign up<span>↗</span></Link>
    </>}
    {notice && <p className="rag-status" role="status">{notice}</p>}
    {error && <p className="rag-error" role="alert">{error}</p>}
  </section>;
}

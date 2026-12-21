"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchWithWorkspaceRole } from "@/lib/supabase/workspace-auth";

type StudentInterestRequest = {
  id: string;
  college_name: string;
  status: "pending" | "done";
  created_at: string;
};

function isStudentInterestRequest(value: unknown): value is StudentInterestRequest {
  if (typeof value !== "object" || value === null) return false;
  const request = value as Record<string, unknown>;
  return typeof request.id === "string"
    && typeof request.college_name === "string"
    && (request.status === "pending" || request.status === "done")
    && typeof request.created_at === "string";
}

function formatCreatedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

async function fetchStudentInterestRequests() {
  const response = await fetchWithWorkspaceRole("student", "/api/v1/assistant/my-interest-requests", { cache: "no-store" });
  const data = await response.json() as { detail?: unknown; items?: unknown };
  if (!response.ok) {
    throw new Error(typeof data.detail === "string" ? data.detail : "Could not load your college inquiries.");
  }
  if (!Array.isArray(data.items) || !data.items.every(isStudentInterestRequest)) {
    throw new Error("Your inquiry history returned invalid information.");
  }
  return data.items;
}

export default function StudentInterestRequests({ hidden }: { hidden: boolean }) {
  const [items, setItems] = useState<StudentInterestRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await fetchStudentInterestRequests());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load your college inquiries.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hidden) return;
    let active = true;
    async function loadRequests() {
      setLoading(true);
      setError("");
      try {
        const requests = await fetchStudentInterestRequests();
        if (active) setItems(requests);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load your college inquiries.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadRequests();
    return () => { active = false; };
  }, [hidden]);

  return <section id="my-inquiries" className="student-inquiries" hidden={hidden} aria-labelledby="student-inquiries-title">
    <header className="student-inquiries-heading">
      <div>
        <p className="eyebrow">YOUR JOURNEY</p>
        <h2 id="student-inquiries-title">College inquiries</h2>
        <p>See the requests you have shared with the College Finder team.</p>
      </div>
      <button type="button" onClick={() => void refresh()} disabled={loading}>
        {loading ? "Loading…" : "Refresh"}
      </button>
    </header>
    {error && <p className="student-inquiries-error" role="alert">{error}</p>}
    {loading && <p className="student-inquiries-state" role="status">Loading your inquiries…</p>}
    {!loading && !error && items.length === 0 && <p className="student-inquiries-state">No college inquiries yet. Requests you send will appear here.</p>}
    {!loading && !error && items.length > 0 && <ul className="student-inquiry-list">
      {items.map(item => <li className="student-inquiry-card" key={item.id}>
        <div>
          <span className={`student-inquiry-status${item.status === "done" ? " is-done" : ""}`}>
            {item.status === "done" ? "Done" : "Pending"}
          </span>
          <h3>{item.college_name}</h3>
        </div>
        <time dateTime={item.created_at}>{formatCreatedAt(item.created_at)}</time>
      </li>)}
    </ul>}
  </section>;
}

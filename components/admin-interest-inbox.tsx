"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchWithWorkspaceRole } from "@/lib/supabase/workspace-auth";

type InterestRequest = {
  id: string;
  student_name: string;
  college_name: string;
  phone_number: string;
  status: "pending" | "done";
  created_at: string;
};

function isInterestRequest(value: unknown): value is InterestRequest {
  if (typeof value !== "object" || value === null) return false;
  const request = value as Record<string, unknown>;
  return typeof request.id === "string"
    && typeof request.student_name === "string"
    && typeof request.college_name === "string"
    && typeof request.phone_number === "string"
    && (request.status === "pending" || request.status === "done")
    && typeof request.created_at === "string";
}

function formatCreatedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
}

async function fetchInterestRequests() {
  const response = await fetchWithWorkspaceRole("admin", "/api/v1/assistant/interest-requests", { cache: "no-store" });
  const data = await response.json() as { detail?: unknown; items?: unknown };
  if (!response.ok) {
    throw new Error(typeof data.detail === "string" ? data.detail : "Could not load student interest requests.");
  }
  const requests = data.items;
  if (!Array.isArray(requests) || !requests.every(isInterestRequest)) {
    throw new Error("The admin inbox returned invalid request data.");
  }
  return requests;
}

export default function AdminInterestInbox({ onCountChange }: { onCountChange?: (count: number) => void }) {
  const [items, setItems] = useState<InterestRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const requests = await fetchInterestRequests();
      setItems(requests);
      onCountChange?.(requests.length);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load student interest requests.");
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  async function markDone(requestId: string) {
    setUpdatingId(requestId);
    setError("");
    try {
      const response = await fetchWithWorkspaceRole(
        "admin",
        `/api/v1/assistant/interest-requests/${encodeURIComponent(requestId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "done" }),
        },
      );
      const data = await response.json() as { detail?: unknown; request?: unknown };
      if (!response.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : "Could not complete this inquiry.");
      }
      const completedRequest = data.request;
      if (!isInterestRequest(completedRequest) || completedRequest.status !== "done") {
        throw new Error("The server did not confirm that this inquiry was completed.");
      }
      setItems(current => current.map(item => item.id === requestId ? completedRequest : item));
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Could not complete this inquiry.");
    } finally {
      setUpdatingId(null);
    }
  }

  useEffect(() => {
    let active = true;
    async function loadInbox() {
      try {
        const requests = await fetchInterestRequests();
        if (active) {
          setItems(requests);
          onCountChange?.(requests.length);
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load student interest requests.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadInbox();
    return () => { active = false; };
  }, [onCountChange]);

  return <section className="admin-interest-inbox" aria-labelledby="admin-interest-inbox-title">
    <header className="admin-interest-inbox-heading">
      <div>
        <p className="eyebrow">STUDENT INQUIRIES</p>
        <h2 id="admin-interest-inbox-title">College interest inbox</h2>
      </div>
      <button type="button" onClick={() => void refresh()} disabled={loading || updatingId !== null}>
        {loading ? "Refreshing…" : "Refresh inbox"}
      </button>
    </header>
    {error && <p className="admin-interest-error" role="alert">{error}</p>}
    {loading && <p className="admin-interest-state" role="status">Loading requests…</p>}
    {!loading && !error && items.length === 0 && <p className="admin-interest-state">No approved student requests yet.</p>}
    {!loading && !error && items.length > 0 && <ul className="admin-interest-list">
      {items.map(item => <li className="admin-interest-card" key={item.id}>
        <div className="admin-interest-card-top">
          <div>
            <span className={`admin-interest-status${item.status === "done" ? " is-done" : ""}`}>
              {item.status === "done" ? "Done" : "Pending follow-up"}
            </span>
            <h3>{item.college_name}</h3>
          </div>
          <div className="admin-interest-card-actions">
            <time dateTime={item.created_at}>{formatCreatedAt(item.created_at)}</time>
            {item.status === "pending" && <button
              className="admin-interest-complete"
              type="button"
              onClick={() => void markDone(item.id)}
              disabled={updatingId !== null}
            >
              {updatingId === item.id ? "Saving…" : "Mark done"}
            </button>}
          </div>
        </div>
        <div className="admin-interest-details">
          <div><span>Student</span><strong>{item.student_name}</strong></div>
          <div><span>Phone</span><a href={`tel:${item.phone_number}`}>{item.phone_number}</a></div>
        </div>
      </li>)}
    </ul>}
  </section>;
}

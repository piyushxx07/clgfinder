import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { WORKSPACE_ROLE_HEADER, type WorkspaceRole } from "@/lib/supabase/workspace-auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const MAX_UPLOAD_REQUEST_BYTES = 11 * 1024 * 1024;
const MAX_JSON_REQUEST_BYTES = 64 * 1024;

export async function forwardToFastAPI(
  request: Request,
  path: string,
  requireAuthentication: boolean,
) {
  let accessToken: string | undefined;
  const requestedRole = request.headers.get(WORKSPACE_ROLE_HEADER);
  const workspaceRole: WorkspaceRole | undefined = requestedRole === "admin" || requestedRole === "student"
    ? requestedRole
    : undefined;
  if (requestedRole && !workspaceRole) {
    return NextResponse.json({ detail: "Select a valid workspace before continuing." }, { status: 400 });
  }
  if (requireAuthentication && !workspaceRole) {
    return NextResponse.json({ detail: "A workspace session is required." }, { status: 401 });
  }

  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL
      && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  );

  if (supabaseConfigured && workspaceRole) {
    const supabase = await createSupabaseServerClient(workspaceRole);
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) {
      return NextResponse.json({ detail: "Could not read the sign-in session." }, { status: 401 });
    }
    if (session) {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        return NextResponse.json({ detail: "Your session is invalid or has expired. Please sign in again." }, { status: 401 });
      }
      accessToken = session.access_token;
    } else if (requireAuthentication) {
      return NextResponse.json({ detail: "Sign in to use the document library." }, { status: 401 });
    }
  } else if (requireAuthentication) {
    return NextResponse.json({ detail: "Supabase authentication is not configured." }, { status: 503 });
  }

  const method = request.method;
  const contentLength = Number(request.headers.get("content-length"));
  const maxRequestBytes = path === "/rag/documents"
    ? MAX_UPLOAD_REQUEST_BYTES
    : MAX_JSON_REQUEST_BYTES;
  if (
    method !== "GET" &&
    method !== "HEAD" &&
    Number.isFinite(contentLength) &&
    contentLength > maxRequestBytes
  ) {
    const detail = path === "/rag/documents"
      ? "PDF upload request exceeds the 10 MB limit."
      : "Request body exceeds the allowed size.";
    return NextResponse.json({ detail }, { status: 413 });
  }
  const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer();
  if (body && body.byteLength > maxRequestBytes) {
    const detail = path === "/rag/documents"
      ? "PDF upload request exceeds the 10 MB limit."
      : "Request body exceeds the allowed size.";
    return NextResponse.json({ detail }, { status: 413 });
  }

  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  if (accessToken) headers.set("authorization", `Bearer ${accessToken}`);

  let upstream: Response;
  try {
    upstream = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ detail: "The FastAPI service could not be reached." }, { status: 502 });
  }

  const responseHeaders = new Headers({
    "Cache-Control": "no-store",
    "Content-Type": upstream.headers.get("content-type") || "application/json",
  });
  return new Response(await upstream.arrayBuffer(), {
    status: upstream.status,
    headers: responseHeaders,
  });
}

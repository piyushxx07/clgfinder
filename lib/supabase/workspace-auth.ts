import type { SupabaseClient } from "@supabase/supabase-js";

export type WorkspaceRole = "admin" | "student";

export const WORKSPACE_ROLE_HEADER = "x-college-finder-role";
export const STUDENT_AUTH_COOKIE_NAME = "college-finder-student-auth";

export function fetchWithWorkspaceRole(
  role: WorkspaceRole,
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set(WORKSPACE_ROLE_HEADER, role);
  return fetch(input, { ...init, headers });
}

export async function restoreLegacyAnonymousStudentSession(
  studentClient: SupabaseClient,
  legacyClient: SupabaseClient,
) {
  const { data: studentResult, error: studentError } = await studentClient.auth.getSession();
  if (studentError) throw studentError;
  if (studentResult.session) return;

  const { data: legacyResult, error: legacyError } = await legacyClient.auth.getSession();
  if (legacyError) throw legacyError;
  const legacySession = legacyResult.session;
  if (!legacySession || legacySession.user.is_anonymous !== true) return;

  const { error: restoreError } = await studentClient.auth.setSession({
    access_token: legacySession.access_token,
    refresh_token: legacySession.refresh_token,
  });
  if (restoreError) throw restoreError;

  const { error: clearLegacyError } = await legacyClient.auth.signOut({ scope: "local" });
  if (clearLegacyError) throw clearLegacyError;
}

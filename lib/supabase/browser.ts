"use client";

import { createBrowserClient } from "@supabase/ssr";
import { STUDENT_AUTH_COOKIE_NAME, type WorkspaceRole } from "@/lib/supabase/workspace-auth";

export function createSupabaseBrowserClient(role: WorkspaceRole) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !publishableKey) {
    throw new Error("Supabase authentication is not configured for the browser.");
  }
  if (role === "student") {
    return createBrowserClient(url, publishableKey, {
      cookieOptions: { name: STUDENT_AUTH_COOKIE_NAME },
      isSingleton: false,
    });
  }
  return createBrowserClient(url, publishableKey);
}

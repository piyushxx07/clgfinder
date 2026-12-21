import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { cookies } from "next/headers";
import { STUDENT_AUTH_COOKIE_NAME, type WorkspaceRole } from "@/lib/supabase/workspace-auth";

export async function createSupabaseServerClient(role: WorkspaceRole) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !publishableKey) {
    throw new Error("Supabase authentication is not configured for the Next.js server.");
  }

  const cookieStore = await cookies();
  return createServerClient(url, publishableKey, {
    ...(role === "student" ? { cookieOptions: { name: STUDENT_AUTH_COOKIE_NAME } } : {}),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Parameters<SetAllCookies>[0]) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options);
        });
      },
    },
  });
}

import { Suspense } from "react";
import LoginClient from "@/components/login-client";

type LoginPageProps = {
  searchParams: Promise<{ role?: string | string[] }>;
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return <Suspense fallback={<main className="auth-page" aria-busy="true" />}>
    <LoginRolePage searchParams={searchParams} />
  </Suspense>;
}

async function LoginRolePage({ searchParams }: LoginPageProps) {
  const { role } = await searchParams;
  return <LoginClient initialRole={role === "admin" ? "admin" : "student"} />;
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Organizer sign in",
  robots: { index: false, follow: false },
};

export default async function LoginPage() {
  if (await isAuthenticated()) {
    redirect("/admin");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <div className="mb-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
          DropKings
        </p>
        <h1 className="mt-2 font-serif text-2xl font-bold tracking-tight text-ink">
          Organizer sign in
        </h1>
        <p className="mt-2 text-sm text-muted">
          The single organizer account. There is no signup or password recovery.
        </p>
      </div>

      <div className="rounded-[var(--radius)] border border-line bg-surface p-6 shadow-sm">
        <LoginForm />
      </div>
    </main>
  );
}

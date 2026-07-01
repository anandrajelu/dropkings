"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "@/lib/actions/auth";

const initialState: LoginState = {};

export function LoginForm() {
  const [state, formAction, pending] = useActionState(
    loginAction,
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-faint">
          Email
        </span>
        <input
          type="email"
          name="email"
          autoComplete="username"
          required
          className="rounded-[10px] border border-line-strong bg-surface px-3.5 py-3 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/15"
        />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-faint">
          Password
        </span>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          className="rounded-[10px] border border-line-strong bg-surface px-3.5 py-3 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/15"
        />
      </label>

      {state.error ? (
        <p
          role="alert"
          className="rounded-[10px] border border-red-line bg-red-bg px-3.5 py-2.5 text-sm text-red"
        >
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="mt-1 rounded-[10px] bg-blue px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-deep disabled:cursor-not-allowed disabled:bg-line-strong"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

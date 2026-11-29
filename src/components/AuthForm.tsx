"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";

export default function AuthForm({
  mode,
  action,
}: {
  mode: "login" | "signup";
  action: (s: FormState, f: FormData) => Promise<FormState>;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <div className="auth card">
      <h1>{mode === "login" ? "Sign in to SocMan" : "Create your account"}</h1>
      {state?.error && <div className="alert error">{state.error}</div>}
      <form action={formAction}>
        {mode === "signup" && (
          <>
            <label htmlFor="name">Name</label>
            <input id="name" name="name" type="text" autoComplete="name" />
          </>
        )}
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required />
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8} />
        <div className="row between" style={{ marginTop: 18 }}>
          <button className="btn" disabled={pending}>{mode === "login" ? "Sign in" : "Create account"}</button>
          {mode === "login" ? <Link href="/signup">Create an account</Link> : <Link href="/login">I have an account</Link>}
        </div>
      </form>
    </div>
  );
}

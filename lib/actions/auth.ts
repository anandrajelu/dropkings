"use server";

import { redirect } from "next/navigation";
import {
  createSession,
  destroySession,
  verifyCredentials,
} from "@/lib/auth/session";

export type LoginState = { error?: string };

export async function loginAction(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Enter your email and password." };
  }

  const ok = await verifyCredentials(email, password);
  if (!ok) {
    return { error: "Invalid email or password." };
  }

  await createSession(process.env.ORGANIZER_EMAIL!);
  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/admin/login");
}

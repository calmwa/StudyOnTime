"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function DemoLogin() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true); setError("");
    try {
      const response = await fetch("/api/demo/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: data.get("username"), password: data.get("password") }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to open the preview.");
      router.replace("/demo/preview");
      router.refresh();
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to open the preview."); setPending(false); }
  }
  return <form onSubmit={submit} className="space-y-4">
    <label className="block text-sm">Demo username<input name="username" autoComplete="off" required maxLength={100} className="mt-2 block w-full rounded-lg border border-border bg-surface px-4 py-3" /></label>
    <label className="block text-sm">Demo password<input name="password" type="password" autoComplete="off" required maxLength={100} className="mt-2 block w-full rounded-lg border border-border bg-surface px-4 py-3" /></label>
    {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    <button disabled={pending} className="w-full rounded-lg bg-emerald-500 px-4 py-3 font-semibold text-black disabled:opacity-50">{pending ? "Opening preview…" : "Log in to demo"}</button>
  </form>;
}

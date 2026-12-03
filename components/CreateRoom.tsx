"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, saveMe } from "./useRoom";

const CURRENCIES = [
  { id: "MYR", label: "RM (Malaysia)" },
  { id: "SGD", label: "S$ (Singapore)" },
  { id: "THB", label: "฿ (Thailand)" },
  { id: "JPY", label: "¥ (Japan)" },
];

export const inputCls =
  "h-14 w-full rounded-2xl border-2 border-teal-200 bg-white px-4 text-lg text-teal-950 outline-none placeholder:text-teal-900/40 focus:border-teal-600 focus:ring-4 focus:ring-teal-600/15";
export const primaryBtn =
  "inline-flex h-14 w-full items-center justify-center rounded-2xl bg-teal-700 px-6 text-lg font-semibold text-white shadow-lg shadow-teal-900/15 transition hover:bg-teal-800 focus:outline-none focus:ring-4 focus:ring-teal-600/30 disabled:opacity-60";

export default function CreateRoom() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [yourName, setYourName] = useState("");
  const [currency, setCurrency] = useState("MYR");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Give the room a name, e.g. Friday supper.");
    if (!yourName.trim()) return setError("What's your name?");
    setBusy(true);
    setError("");
    try {
      const { id, memberId } = await api<{ id: string; memberId: string }>("/api/room", {
        body: { name, yourName, currency },
      });
      saveMe(id, memberId);
      router.push(`/r/${id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 rounded-3xl border border-teal-900/10 bg-white p-5 shadow-sm sm:p-6" noValidate>
      <div>
        <label htmlFor="room" className="mb-1 block text-base font-semibold text-teal-950">
          What&apos;s it for?
        </label>
        <input id="room" className={inputCls} placeholder="e.g. Friday supper, Genting trip" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label htmlFor="you" className="mb-1 block text-base font-semibold text-teal-950">
          Your name
        </label>
        <input id="you" className={inputCls} placeholder="e.g. Jun Xi" value={yourName} maxLength={40} autoComplete="given-name" onChange={(e) => setYourName(e.target.value)} />
      </div>
      <div>
        <label htmlFor="cur" className="mb-1 block text-base font-semibold text-teal-950">
          Settle in
        </label>
        <select id="cur" className={inputCls} value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {CURRENCIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      {error && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-base font-medium text-red-700">{error}</p>}
      <button type="submit" className={primaryBtn} disabled={busy}>
        {busy ? "Creating…" : "Create room →"}
      </button>
    </form>
  );
}

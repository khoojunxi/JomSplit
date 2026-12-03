"use client";

import Link from "next/link";
import { use, useState, type FormEvent } from "react";
import { browser } from "react-dom";
import type { RoomState } from "@/lib/types";
import { formatMoney, splitBill, toHome } from "@/lib/split";
import { settleUp } from "@/lib/settle";
import { api, useRoom } from "./useRoom";
import { inputCls, primaryBtn } from "./CreateRoom";

type Tab = "bills" | "settle" | "people";

export function nameOf(state: RoomState, id: string) {
  return state.room.members.find((m) => m.id === id)?.name ?? "Someone";
}

function shareLink(state: RoomState) {
  const url = typeof window !== "undefined" ? window.location.origin + `/r/${state.room.id}` : "";
  return { url, text: `Join "${state.room.name}" on KiraKira and tap what you had: ${url}` };
}

/** "Who are you?" Tap your name or add it. */
function WhoAreYou({ state, onPick }: { state: RoomState; onPick: (id: string) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function join(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const { member } = await api<{ member: { id: string } }>(`/api/room/${state.room.id}/members`, { body: { name } });
      onPick(member.id);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <section className="mt-6 rounded-3xl border-2 border-amber-300 bg-amber-50 p-5">
      <h2 className="text-2xl font-bold text-teal-950">Who are you?</h2>
      <p className="mt-1 text-base text-teal-900/75">Tap your name, so we know which items are yours.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {state.room.members.map((m) => (
          <button key={m.id} type="button" onClick={() => onPick(m.id)} className="min-h-12 rounded-2xl border-2 border-teal-700 bg-white px-5 text-lg font-semibold text-teal-800 hover:bg-teal-50">
            {m.name}
          </button>
        ))}
      </div>
      <form onSubmit={join} className="mt-4 flex gap-2">
        <input className={inputCls} placeholder="Not here? Type your name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} aria-label="Your name" />
        <button type="submit" disabled={busy} className="h-14 shrink-0 rounded-2xl bg-teal-700 px-5 text-lg font-semibold text-white disabled:opacity-60">
          Join
        </button>
      </form>
      {error && <p className="mt-2 text-red-700">{error}</p>}
    </section>
  );
}

function Bills({ state, me }: { state: RoomState; me: string | null }) {
  const cur = state.room.currency;
  if (!state.bills.length) {
    return (
      <div className="mt-6 rounded-3xl bg-white p-6 text-center shadow-sm">
        <p className="text-4xl">🧾</p>
        <p className="mt-2 text-xl font-semibold text-teal-950">No bills yet</p>
        <p className="mt-1 text-base text-teal-900/70">Add the first receipt and everyone can tap what they had.</p>
      </div>
    );
  }
  return (
    <ul className="mt-6 grid gap-3">
      {[...state.bills].reverse().map((b) => {
        const s = splitBill(b, state.claims);
        const mine = me ? s.shares.find((x) => x.memberId === me) : undefined;
        return (
          <li key={b.id}>
            <Link href={`/r/${state.room.id}/b/${b.id}`} className="block rounded-3xl border border-teal-900/10 bg-white p-5 shadow-sm hover:border-teal-400">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xl font-semibold text-teal-950">{b.title}</p>
                  <p className="text-base text-teal-900/70">
                    {formatMoney(b.totalCents, b.currency)} · paid by {nameOf(state, b.paidBy)}
                  </p>
                </div>
                {me && (
                  <div className="text-right">
                    <p className="text-sm text-teal-900/60">Your share</p>
                    <p className="text-xl font-bold text-teal-800">{formatMoney(mine?.totalCents ?? 0, b.currency)}</p>
                    {b.currency !== cur && mine && (
                      <p className="text-sm text-teal-900/60">≈ {formatMoney(toHome(mine.totalCents, b.fxToHome), cur)}</p>
                    )}
                  </div>
                )}
              </div>
              {s.unclaimed.length > 0 && (
                <p className="mt-3 inline-flex rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900">
                  {s.unclaimed.length} {s.unclaimed.length === 1 ? "item" : "items"} not claimed yet. Tap to claim
                </p>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Settle({ state, me, refresh }: { state: RoomState; me: string | null; refresh: () => void }) {
  const cur = state.room.currency;
  const transfers = settleUp(state);
  const [busy, setBusy] = useState<string | null>(null);
  const unclaimed = state.bills.reduce((n, b) => n + splitBill(b, state.claims).unclaimed.length, 0);

  async function markPaid(from: string, to: string, cents: number) {
    setBusy(`${from}-${to}`);
    try {
      await api(`/api/room/${state.room.id}/payments`, { body: { from, to, cents } });
      refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mt-6">
      {unclaimed > 0 && (
        <p className="mb-3 rounded-2xl bg-amber-50 px-4 py-3 text-base text-amber-900">
          ⚠️ {unclaimed} {unclaimed === 1 ? "item hasn't" : "items haven't"} been claimed yet, so these amounts may still change.
        </p>
      )}
      {transfers.length === 0 ? (
        <div className="rounded-3xl bg-white p-6 text-center shadow-sm">
          <p className="text-4xl">🎉</p>
          <p className="mt-2 text-xl font-semibold text-teal-950">Everyone is square!</p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {transfers.map((t) => {
            const mineToPay = t.from === me;
            const mineToGet = t.to === me;
            return (
              <li key={`${t.from}-${t.to}`} className={`rounded-3xl border bg-white p-5 shadow-sm ${mineToPay ? "border-amber-400" : "border-teal-900/10"}`}>
                <p className="text-lg text-teal-950">
                  <b>{mineToPay ? "You" : nameOf(state, t.from)}</b> pay{mineToPay ? "" : "s"}{" "}
                  <b>{mineToGet ? "you" : nameOf(state, t.to)}</b>
                </p>
                <p className="mt-1 text-3xl font-bold text-teal-800">{formatMoney(t.cents, cur)}</p>
                {(mineToPay || mineToGet) && (
                  <button
                    type="button"
                    disabled={busy === `${t.from}-${t.to}`}
                    onClick={() => markPaid(t.from, t.to, t.cents)}
                    className="mt-3 h-12 rounded-2xl bg-green-600 px-5 text-lg font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                  >
                    {mineToPay ? "✅ I've paid" : "✅ Mark as received"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {state.payments.length > 0 && (
        <details className="mt-6 rounded-2xl bg-white/60 p-4">
          <summary className="cursor-pointer text-base font-semibold text-teal-900">Payments so far ({state.payments.length})</summary>
          <ul className="mt-2 grid gap-1 text-base text-teal-900/80">
            {state.payments.map((p) => (
              <li key={p.id}>
                {nameOf(state, p.from)} → {nameOf(state, p.to)}: {formatMoney(p.cents, cur)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function People({ state, me, onSwitch }: { state: RoomState; me: string | null; onSwitch: () => void }) {
  return (
    <section className="mt-6">
      <ul className="grid gap-2">
        {state.room.members.map((m) => (
          <li key={m.id} className="flex items-center justify-between rounded-2xl bg-white px-5 py-4 shadow-sm">
            <span className="text-lg font-semibold text-teal-950">
              {m.name} {m.id === me && <span className="text-base font-normal text-teal-700">(you)</span>}
            </span>
            {m.payInfo?.qrImage && <span className="text-sm text-teal-700">QR added</span>}
          </li>
        ))}
      </ul>
      {me && (
        <button type="button" onClick={onSwitch} className="mt-4 h-12 text-base font-semibold text-teal-800 underline">
          Not {nameOf(state, me)}? Switch person
        </button>
      )}
    </section>
  );
}

export default function RoomApp({ id }: { id: string }) {
  use(browser("Your name in this room is remembered on this device."));
  const { state, error, refresh, me, setMe } = useRoom(id);
  const [tab, setTab] = useState<Tab>("bills");
  const [copied, setCopied] = useState(false);

  if (!state) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-xl text-teal-900">{error ?? "Opening room…"}</p>
        {error && (
          <Link href="/" className="mt-6 inline-block text-lg font-semibold text-teal-800 underline">
            Make a new room
          </Link>
        )}
      </main>
    );
  }

  const { url, text } = shareLink(state);
  const tabs: { id: Tab; label: string }[] = [
    { id: "bills", label: "🧾 Bills" },
    { id: "settle", label: "💸 Settle up" },
    { id: "people", label: `👥 People (${state.room.members.length})` },
  ];

  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-32 pt-5">
      <header>
        <Link href="/" className="text-base font-semibold text-teal-800">
          KiraKira
        </Link>
        <h1 className="mt-1 text-3xl font-bold text-teal-950">{state.room.name}</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 items-center gap-2 rounded-2xl bg-green-600 px-5 text-base font-semibold text-white hover:bg-green-700"
          >
            Share on WhatsApp
          </a>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {
                /* clipboard blocked: the WhatsApp button still works */
              }
            }}
            className="inline-flex h-12 items-center rounded-2xl border-2 border-teal-700 bg-white px-5 text-base font-semibold text-teal-800"
          >
            {copied ? "Copied ✓" : "Copy link"}
          </button>
        </div>
      </header>

      {!me && <WhoAreYou state={state} onPick={setMe} />}

      <nav className="mt-6 grid grid-cols-3 gap-2" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-12 rounded-2xl px-2 text-base font-semibold ${tab === t.id ? "bg-teal-700 text-white" : "bg-white text-teal-800"}`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "bills" && <Bills state={state} me={me} />}
      {tab === "settle" && <Settle state={state} me={me} refresh={refresh} />}
      {tab === "people" && <People state={state} me={me} onSwitch={() => setMe(null)} />}

      {tab === "bills" && (
        <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-background via-background to-transparent px-4 pb-5 pt-8">
          <div className="mx-auto max-w-xl">
            <Link href={`/r/${id}/new`} className={primaryBtn}>
              + Add a bill
            </Link>
          </div>
        </div>
      )}
      {error && <p className="mt-4 text-center text-base text-amber-800">{error}</p>}
    </main>
  );
}

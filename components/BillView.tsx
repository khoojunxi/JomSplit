"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";
import { browser } from "react-dom";
import { claimKey, type Claims } from "@/lib/types";
import { formatMoney, splitBill, toHome } from "@/lib/split";
import { api, useRoom } from "./useRoom";
import { nameOf } from "./RoomApp";

export default function BillView({ roomId, billId }: { roomId: string; billId: string }) {
  use(browser("Your name in this room is remembered on this device."));
  const router = useRouter();
  const { state, error, refresh, me } = useRoom(roomId);
  // Taps show instantly; the server copy catches up on the next refresh.
  const [pending, setPending] = useState<Claims>({});

  if (!state) return <p className="py-16 text-center text-xl text-teal-900">{error ?? "Opening bill…"}</p>;
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-xl text-teal-900">This bill was removed.</p>
        <Link href={`/r/${roomId}`} className="mt-4 inline-block text-lg font-semibold text-teal-800 underline">
          Back to the room
        </Link>
      </main>
    );
  }

  const claims: Claims = { ...state.claims, ...pending };
  const split = splitBill(bill, claims);
  const cur = bill.currency;
  const home = state.room.currency;
  const mine = me ? split.shares.find((s) => s.memberId === me) : undefined;

  async function toggle(itemId: string) {
    if (!me) return;
    const key = claimKey(bill!.id, itemId);
    const current = claims[key] ?? [];
    const on = !current.includes(me);
    setPending((p) => ({ ...p, [key]: on ? [...current, me] : current.filter((x) => x !== me) }));
    try {
      await api(`/api/room/${roomId}/claims`, { body: { billId: bill!.id, itemId, memberId: me, on } });
      await refresh();
    } finally {
      setPending((p) => {
        const next = { ...p };
        delete next[key];
        return next;
      });
    }
  }

  async function remove() {
    if (!confirm(`Delete "${bill!.title}"? Everyone's claims on it will be lost.`)) return;
    await api(`/api/room/${roomId}/bills?billId=${bill!.id}`, { method: "DELETE" });
    router.push(`/r/${roomId}`);
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-40 pt-5">
      <Link href={`/r/${roomId}`} className="inline-flex min-h-11 items-center text-base font-semibold text-teal-800">
        ← {state.room.name}
      </Link>
      <h1 className="mt-1 text-3xl font-bold text-teal-950">{bill.title}</h1>
      <p className="text-lg text-teal-900/75">
        {formatMoney(bill.totalCents, cur)} · paid by {nameOf(state, bill.paidBy)}
        {cur !== home && ` · 1 ${cur} = ${bill.fxToHome.toFixed(4)} ${home}${bill.fxSource === "manual" ? " (manual rate)" : ""}`}
      </p>

      {!me && (
        <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-base text-amber-900">
          <Link href={`/r/${roomId}`} className="font-semibold underline">
            Tell us who you are
          </Link>{" "}
          to tap your items.
        </p>
      )}

      <h2 className="mt-6 text-xl font-bold text-teal-950">Tap what you had</h2>
      <p className="text-base text-teal-900/70">Shared something? Everyone who shared it taps it, and it&apos;s split evenly.</p>
      <ul className="mt-3 grid gap-2">
        {bill.items.map((item) => {
          const who = [...new Set(claims[claimKey(bill.id, item.id)] ?? [])];
          const mineTapped = !!me && who.includes(me);
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => toggle(item.id)}
                disabled={!me}
                aria-pressed={mineTapped}
                className={`w-full rounded-2xl border-2 px-4 py-3 text-left transition ${
                  mineTapped ? "border-teal-700 bg-teal-50" : who.length ? "border-teal-900/10 bg-white" : "border-amber-300 bg-white"
                }`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="text-lg font-semibold text-teal-950">
                    {mineTapped ? "✅ " : ""}
                    {item.name}
                    {item.qty > 1 && <span className="font-normal text-teal-900/60"> ×{item.qty}</span>}
                  </span>
                  <span className="shrink-0 text-lg font-semibold text-teal-900">{formatMoney(item.lineCents, cur)}</span>
                </span>
                <span className="mt-1 block text-sm text-teal-900/70">
                  {who.length ? who.map((id) => (id === me ? "You" : nameOf(state, id))).join(", ") : "Nobody yet"}
                  {who.length > 1 && ` · ${formatMoney(Math.round(item.lineCents / who.length), cur)} each`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-base text-teal-900/70">
        Service charge {formatMoney(bill.charges.serviceCents, cur)} · SST {formatMoney(bill.charges.taxCents, cur)}
        {bill.charges.roundingCents !== 0 && ` · rounding ${formatMoney(bill.charges.roundingCents, cur)}`}
        {bill.charges.otherCents !== 0 && ` · other ${formatMoney(bill.charges.otherCents, cur)}`}
      </p>
      {split.mismatchCents !== 0 && (
        <p className="mt-2 rounded-2xl bg-amber-50 px-4 py-3 text-base text-amber-900">
          ⚠️ The items and charges add up to {formatMoney(bill.totalCents + split.mismatchCents, cur)}, but the total is{" "}
          {formatMoney(bill.totalCents, cur)}. The difference is shared too. Check the receipt if it looks wrong.
        </p>
      )}

      <h2 className="mt-8 text-xl font-bold text-teal-950">Everyone&apos;s share</h2>
      {split.unclaimed.length > 0 && (
        <p className="mt-2 rounded-2xl bg-amber-50 px-4 py-3 text-base text-amber-900">
          Still unclaimed: {split.unclaimed.map((u) => u.name).join(", ")}.
        </p>
      )}
      <ul className="mt-3 grid gap-2">
        {split.shares.map((s) => (
          <li key={s.memberId} className={`rounded-2xl bg-white px-4 py-3 shadow-sm ${s.memberId === me ? "ring-2 ring-teal-600" : ""}`}>
            <div className="flex items-center justify-between">
              <span className="text-lg font-semibold text-teal-950">{s.memberId === me ? "You" : nameOf(state, s.memberId)}</span>
              <span className="text-xl font-bold text-teal-800">
                {formatMoney(s.totalCents, cur)}
                {cur !== home && <span className="ml-1 text-sm font-normal text-teal-900/60">≈ {formatMoney(toHome(s.totalCents, bill.fxToHome), home)}</span>}
              </span>
            </div>
            <p className="text-sm text-teal-900/70">
              Food {formatMoney(s.itemsCents, cur)} + service {formatMoney(s.serviceCents, cur)} + SST {formatMoney(s.taxCents, cur)}
              {s.otherCents !== 0 && ` ${s.otherCents < 0 ? "−" : "+"} ${bill.charges.otherCents < 0 ? "discount" : "rounding"} ${formatMoney(Math.abs(s.otherCents), cur)}`}
            </p>
          </li>
        ))}
      </ul>

      <button type="button" onClick={remove} className="mt-8 h-12 text-base font-semibold text-red-700 underline">
        Delete this bill
      </button>

      {me && (
        <div className="fixed inset-x-0 bottom-0 border-t border-teal-900/10 bg-white/95 px-4 py-4 backdrop-blur">
          <div className="mx-auto flex max-w-xl items-center justify-between">
            <span className="text-lg text-teal-900">Your share</span>
            <span className="text-3xl font-bold text-teal-800">{formatMoney(mine?.totalCents ?? 0, cur)}</span>
          </div>
        </div>
      )}
    </main>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";
import { browser } from "react-dom";
import type { Currency } from "@/lib/types";
import { formatMoney } from "@/lib/split";
import { centsToInput, computeCharges, parseMoney, roundingTo5Sen } from "@/lib/money";
import { shrinkImage } from "@/lib/image";
import type { ReceiptDraft } from "@/lib/receipt";
import { api, useRoom } from "./useRoom";
import { inputCls, primaryBtn } from "./CreateRoom";

export interface DraftItem {
  key: string;
  name: string;
  qty: string;
  price: string; // line total as typed, e.g. "12.50"
}

let seq = 0;
export const blankItem = (): DraftItem => ({ key: `n${++seq}`, name: "", qty: "1", price: "" });

const small =
  "h-12 w-full min-w-0 rounded-xl border-2 border-teal-200 bg-white px-3 text-base text-teal-950 outline-none focus:border-teal-600";
const pill = (on: boolean) =>
  `h-11 min-w-12 rounded-xl px-3 text-base font-semibold ${on ? "bg-teal-700 text-white" : "bg-teal-50 text-teal-800"}`;

type ReceiptCharges = { service: string; tax: string; discount: string; rounding: string; total: string };
const RECEIPT_FIELDS: [keyof ReceiptCharges, string][] = [
  ["service", "Service charge"],
  ["tax", "SST / tax"],
  ["discount", "Discount"],
  ["rounding", "Rounding"],
  ["total", "Total on receipt"],
];

export default function NewBill({ roomId }: { roomId: string }) {
  use(browser("Your name in this room is remembered on this device."));
  const router = useRouter();
  const { state, error: loadError, me } = useRoom(roomId);

  const [title, setTitle] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const [currency, setCurrency] = useState<Currency | "">("");
  const [fx, setFx] = useState("1");
  const [items, setItems] = useState<DraftItem[]>([blankItem(), blankItem()]);
  // Typed-in bills: percentages. After a receipt photo: the receipt's exact amounts.
  const [servicePct, setServicePct] = useState(0);
  const [sstPct, setSstPct] = useState(0);
  const [sstOnService, setSstOnService] = useState(true);
  const [round5, setRound5] = useState(false);
  const [discount, setDiscount] = useState("");
  const [receipt, setReceipt] = useState<ReceiptCharges | null>(null);
  const [reading, setReading] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!state) return <p className="py-16 text-center text-xl text-teal-900">{loadError ?? "Opening room…"}</p>;

  const home = state.room.currency;
  const cur = (currency || home) as Currency;
  const payer = paidBy || me || state.room.members[0]?.id || "";
  const parsed = items.map((it) => ({ ...it, cents: parseMoney(it.price), q: Math.max(1, parseInt(it.qty) || 1) }));
  const filled = parsed.filter((it) => it.name.trim() || it.price.trim());
  const subtotal = filled.reduce((a, it) => a + (it.cents ?? 0), 0);

  let serviceCents: number, taxCents: number, discountCents: number, roundingCents: number, total: number;
  if (receipt) {
    serviceCents = parseMoney(receipt.service) ?? 0;
    taxCents = parseMoney(receipt.tax) ?? 0;
    discountCents = -Math.abs(parseMoney(receipt.discount) ?? 0);
    roundingCents = parseMoney(receipt.rounding) ?? 0;
    total = parseMoney(receipt.total) ?? 0;
  } else {
    ({ serviceCents, taxCents } = computeCharges(subtotal, servicePct, sstPct, sstOnService));
    discountCents = -Math.abs(parseMoney(discount) ?? 0);
    const before = subtotal + serviceCents + taxCents + discountCents;
    roundingCents = round5 && cur === "MYR" ? roundingTo5Sen(before) : 0;
    total = before + roundingCents;
  }
  // Only with a receipt: the parts don't add up to the total printed on it.
  const mismatch = subtotal + serviceCents + taxCents + discountCents + roundingCents - total;

  const update = (key: string, patch: Partial<DraftItem>) =>
    setItems((list) => list.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  async function readReceipt(file: File | undefined) {
    if (!file) return;
    setError("");
    setReading(true);
    try {
      const image = await shrinkImage(file);
      const { draft } = await api<{ draft: ReceiptDraft }>("/api/receipt", { body: { image, currency: cur } });
      setTitle((t) => t || draft.title);
      setCurrency(draft.currency);
      setItems(
        draft.items.length
          ? draft.items.map((it) => ({ ...blankItem(), name: it.name, qty: String(it.qty), price: centsToInput(it.lineCents) }))
          : [blankItem(), blankItem()]
      );
      setReceipt({
        service: centsToInput(draft.charges.serviceCents),
        tax: centsToInput(draft.charges.taxCents),
        discount: centsToInput(Math.abs(draft.charges.otherCents)),
        rounding: centsToInput(draft.charges.roundingCents),
        total: centsToInput(draft.totalCents),
      });
      setWarnings(draft.warnings);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  }

  async function save() {
    setError("");
    if (!title.trim()) return setError("Give the bill a name, e.g. Mamak Bistro.");
    if (!filled.length) return setError("Add at least one item.");
    const bad = filled.find((it) => !it.name.trim() || it.cents === null || it.cents <= 0);
    if (bad) return setError(`Check "${bad.name || "an item"}": it needs a name and a price.`);
    const rate = cur === home ? 1 : Number(fx);
    if (!(rate > 0)) return setError(`Type how much 1 ${cur} is in ${home}.`);
    if (total <= 0) return setError("The total must be more than zero.");
    setBusy(true);
    try {
      const { bill } = await api<{ bill: { id: string } }>(`/api/room/${roomId}/bills`, {
        body: {
          title,
          paidBy: payer,
          currency: cur,
          fxToHome: rate,
          ...(cur !== home ? { fxSource: "manual" } : {}),
          items: filled.map((it) => ({ name: it.name.trim(), qty: it.q, lineCents: it.cents! })),
          charges: { serviceCents, taxCents, roundingCents, otherCents: discountCents },
          totalCents: total,
        },
      });
      router.push(`/r/${roomId}/b/${bill.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-44 pt-5">
      <Link href={`/r/${roomId}`} className="inline-flex min-h-11 items-center text-base font-semibold text-teal-800">
        ← {state.room.name}
      </Link>
      <h1 className="mt-1 text-3xl font-bold text-teal-950">Add a bill</h1>

      <label
        className={`mt-5 flex h-20 cursor-pointer items-center justify-center gap-3 rounded-3xl border-2 border-dashed text-xl font-semibold transition ${
          reading ? "border-teal-300 bg-teal-50 text-teal-700" : "border-teal-600 bg-white text-teal-800 hover:bg-teal-50"
        }`}
      >
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          disabled={reading}
          onChange={(e) => {
            void readReceipt(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {reading ? "🔍 Reading your receipt…" : receipt ? "📸 Snap again" : "📸 Snap the receipt"}
      </label>
      <p className="mt-2 text-center text-sm text-teal-900/60">
        {receipt ? "Check the items below and fix anything the AI misread." : "Or type the items in below."}
      </p>
      {warnings.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {warnings.map((w) => (
            <li key={w} className="rounded-2xl bg-amber-50 px-4 py-3 text-base text-amber-900">
              ⚠️ {w}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 grid gap-4">
        <label className="block">
          <span className="mb-1 block text-base font-semibold text-teal-950">Where / what</span>
          <input className={inputCls} placeholder="e.g. Mamak Bistro, Grab to Genting" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-base font-semibold text-teal-950">Who paid?</span>
            <select className={inputCls} value={payer} onChange={(e) => setPaidBy(e.target.value)}>
              {state.room.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === me ? `${m.name} (you)` : m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-base font-semibold text-teal-950">Currency</span>
            <select className={inputCls} value={cur} onChange={(e) => setCurrency(e.target.value as Currency)}>
              {["MYR", "SGD", "THB", "JPY"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        {cur !== home && (
          <label className="block">
            <span className="mb-1 block text-base font-semibold text-teal-950">
              1 {cur} = ? {home}
            </span>
            <input className={inputCls} inputMode="decimal" value={fx} onChange={(e) => setFx(e.target.value)} />
          </label>
        )}
      </div>

      <h2 className="mt-8 text-xl font-bold text-teal-950">Items</h2>
      <p className="text-base text-teal-900/70">Price for the whole line (e.g. 3 teh tarik = 7.50).</p>
      <ul className="mt-3 grid gap-2">
        {items.map((it, i) => (
          <li
            key={it.key}
            className="grid grid-cols-[3.5rem_1fr_2.5rem] gap-2 rounded-2xl bg-white/60 p-2 sm:grid-cols-[1fr_3.5rem_6rem_2.5rem] sm:bg-transparent sm:p-0"
          >
            <input className={`${small} col-span-3 sm:col-span-1`} placeholder={i === 0 ? "Roti canai" : "Item"} value={it.name} maxLength={80} onChange={(e) => update(it.key, { name: e.target.value })} aria-label="Item name" />
            <input className={`${small} text-center`} inputMode="numeric" value={it.qty} onChange={(e) => update(it.key, { qty: e.target.value })} aria-label="Quantity" />
            <input className={`${small} text-right`} inputMode="decimal" placeholder="0.00" value={it.price} onChange={(e) => update(it.key, { price: e.target.value })} aria-label="Price" />
            <button
              type="button"
              onClick={() => setItems((l) => (l.length > 1 ? l.filter((x) => x.key !== it.key) : l))}
              className="h-12 rounded-xl text-xl text-teal-900/60 hover:bg-red-50 hover:text-red-700"
              aria-label="Remove item"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setItems((l) => [...l, blankItem()])} className="mt-2 h-12 rounded-xl px-2 text-base font-semibold text-teal-800">
        + Add item
      </button>

      <h2 className="mt-6 text-xl font-bold text-teal-950">Charges</h2>
      {receipt ? (
        <div className="mt-2 grid gap-3 rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-sm text-teal-900/60">From the receipt. Change any amount if it was misread.</p>
          {RECEIPT_FIELDS.map(([k, label]) => (
            <label key={k} className="flex items-center justify-between gap-2">
              <span className={`text-base ${k === "total" ? "font-bold" : "font-semibold"} text-teal-950`}>{label}</span>
              <input className={`${small} w-32 text-right`} inputMode="decimal" value={receipt[k]} onChange={(e) => setReceipt({ ...receipt, [k]: e.target.value })} />
            </label>
          ))}
          <button type="button" onClick={() => setReceipt(null)} className="justify-self-start text-sm font-semibold text-teal-800 underline">
            Use percentages instead
          </button>
        </div>
      ) : (
        <div className="mt-2 grid gap-3 rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-20 text-base font-semibold text-teal-950">Service</span>
            {[0, 5, 10].map((p) => (
              <button key={p} type="button" onClick={() => setServicePct(p)} className={pill(servicePct === p)}>
                {p === 0 ? "None" : `${p}%`}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-20 text-base font-semibold text-teal-950">SST</span>
            {[0, 6, 8].map((p) => (
              <button key={p} type="button" onClick={() => setSstPct(p)} className={pill(sstPct === p)}>
                {p === 0 ? "None" : `${p}%`}
              </button>
            ))}
          </div>
          {sstPct > 0 && servicePct > 0 && (
            <label className="flex items-center gap-2 text-base text-teal-900">
              <input type="checkbox" checked={sstOnService} onChange={(e) => setSstOnService(e.target.checked)} className="h-5 w-5" />
              SST also on the service charge (most restaurants)
            </label>
          )}
          <label className="flex items-center gap-2">
            <span className="w-20 text-base font-semibold text-teal-950">Discount</span>
            <input className={`${small} w-28 text-right`} inputMode="decimal" placeholder="0.00" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </label>
          {cur === "MYR" && (
            <label className="flex items-center gap-2 text-base text-teal-900">
              <input type="checkbox" checked={round5} onChange={(e) => setRound5(e.target.checked)} className="h-5 w-5" />
              Round to the nearest 5 sen (like the receipt)
            </label>
          )}
        </div>
      )}

      <dl className="mt-4 grid gap-1 rounded-2xl bg-teal-50 p-4 text-base text-teal-900">
        <div className="flex justify-between">
          <dt>Subtotal</dt>
          <dd>{formatMoney(subtotal, cur)}</dd>
        </div>
        {serviceCents !== 0 && (
          <div className="flex justify-between">
            <dt>Service{receipt ? "" : ` ${servicePct}%`}</dt>
            <dd>{formatMoney(serviceCents, cur)}</dd>
          </div>
        )}
        {taxCents !== 0 && (
          <div className="flex justify-between">
            <dt>SST{receipt ? "" : ` ${sstPct}%`}</dt>
            <dd>{formatMoney(taxCents, cur)}</dd>
          </div>
        )}
        {discountCents !== 0 && (
          <div className="flex justify-between">
            <dt>Discount</dt>
            <dd>{formatMoney(discountCents, cur)}</dd>
          </div>
        )}
        {roundingCents !== 0 && (
          <div className="flex justify-between">
            <dt>Rounding</dt>
            <dd>{formatMoney(roundingCents, cur)}</dd>
          </div>
        )}
        <div className="mt-1 flex justify-between border-t border-teal-900/10 pt-2 text-xl font-bold text-teal-950">
          <dt>Total</dt>
          <dd>{formatMoney(total, cur)}</dd>
        </div>
      </dl>
      {mismatch !== 0 ? (
        <p className="mt-2 rounded-2xl bg-amber-50 px-4 py-3 text-base text-amber-900">
          ⚠️ Items and charges add up to {formatMoney(total + mismatch, cur)}, but the receipt total is {formatMoney(total, cur)}.
          Fix an item, or save anyway (the difference is shared fairly).
        </p>
      ) : (
        <p className="mt-2 text-sm text-teal-900/60">Check this matches the total on the receipt.</p>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-base font-medium text-red-700">
          {error}
        </p>
      )}

      <div className="fixed inset-x-0 bottom-0 border-t border-teal-900/10 bg-white/95 px-4 py-4 backdrop-blur">
        <div className="mx-auto max-w-xl">
          <button type="button" onClick={save} disabled={busy || reading} className={primaryBtn}>
            {busy ? "Saving…" : `Save bill · ${formatMoney(total, cur)}`}
          </button>
        </div>
      </div>
    </main>
  );
}

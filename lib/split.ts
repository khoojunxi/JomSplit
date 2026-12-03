// Fair split of one bill. Each person pays for what they claimed, plus the same share of
// service charge, SST, rounding and discounts, so the shares always add up to the receipt
// total exactly. All maths in integer cents.

import { claimKey, type Bill, type Claims } from "./types";

export interface PersonShare {
  memberId: string;
  itemsCents: number; // their claimed items
  serviceCents: number;
  taxCents: number;
  otherCents: number; // rounding + discounts + other fees
  totalCents: number; // what they owe for this bill (bill currency)
  lines: { itemId: string; name: string; cents: number; sharedWith: number }[];
}

export interface BillSplit {
  shares: PersonShare[];
  unclaimed: { itemId: string; name: string; cents: number }[];
  itemsTotalCents: number;
  /** items + charges − total; non-zero means the receipt numbers don't add up. */
  mismatchCents: number;
}

/**
 * Split `total` into parts proportional to `weights`, in whole cents, so the parts sum to
 * `total` exactly. Leftover cents go to the largest fractional remainders (ties: lower index).
 */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || weights.length === 0) return weights.map(() => 0);
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const raw = weights.map((w) => (abs * w) / sum);
  const base = raw.map(Math.floor);
  let left = abs - base.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    base[i] += 1;
    left -= 1;
  }
  return base.map((v) => v * sign);
}

export function splitBill(bill: Bill, claims: Claims): BillSplit {
  const people = new Map<string, PersonShare>();
  const get = (id: string) => {
    let p = people.get(id);
    if (!p) {
      p = { memberId: id, itemsCents: 0, serviceCents: 0, taxCents: 0, otherCents: 0, totalCents: 0, lines: [] };
      people.set(id, p);
    }
    return p;
  };

  const unclaimed: BillSplit["unclaimed"] = [];
  for (const item of bill.items) {
    const who = [...new Set(claims[claimKey(bill.id, item.id)] ?? [])].sort();
    if (!who.length) {
      unclaimed.push({ itemId: item.id, name: item.name, cents: item.lineCents });
      continue;
    }
    // Shared item: split evenly between the people who tapped it.
    const parts = allocate(item.lineCents, who.map(() => 1));
    who.forEach((m, k) => {
      const p = get(m);
      p.itemsCents += parts[k];
      p.lines.push({ itemId: item.id, name: item.name, cents: parts[k], sharedWith: who.length });
    });
  }

  const itemsTotalCents = bill.items.reduce((a, i) => a + i.lineCents, 0);
  const c = bill.charges;
  const mismatchCents = itemsTotalCents + c.serviceCents + c.taxCents + c.roundingCents + c.otherCents - bill.totalCents;

  const shares = [...people.values()].sort((a, b) => a.memberId.localeCompare(b.memberId));
  const weights = shares.map((s) => s.itemsCents);
  const claimedTotal = weights.reduce((a, b) => a + b, 0);

  if (claimedTotal > 0) {
    // Charges are shared in proportion to what each person ordered. Unclaimed items keep their
    // own share (the last weight), which is simply not assigned to anyone yet.
    const unclaimedCents = unclaimed.reduce((a, u) => a + u.cents, 0);
    const w = [...weights, unclaimedCents];
    // "rest" = rounding, discounts, other fees and any receipt mismatch, so totals match the receipt.
    const rest = bill.totalCents - itemsTotalCents - c.serviceCents - c.taxCents;
    const service = allocate(c.serviceCents, w);
    const tax = allocate(c.taxCents, w);
    const other = allocate(rest, w);
    shares.forEach((s, k) => {
      s.serviceCents = service[k];
      s.taxCents = tax[k];
      s.otherCents = other[k];
    });
  }
  for (const s of shares) s.totalCents = s.itemsCents + s.serviceCents + s.taxCents + s.otherCents;

  return { shares, unclaimed, itemsTotalCents, mismatchCents };
}

/** Convert bill-currency cents to room-currency cents. */
export function toHome(cents: number, fx: number): number {
  return Math.round(cents * fx);
}

export function formatMoney(cents: number, currency: string): string {
  const symbol: Record<string, string> = { MYR: "RM", SGD: "S$", THB: "฿", JPY: "¥" };
  if (currency === "JPY") return `${symbol.JPY}${Math.round(cents / 100).toLocaleString("en-MY")}`;
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${symbol[currency] ?? currency + " "}${Math.floor(abs / 100).toLocaleString("en-MY")}.${String(abs % 100).padStart(2, "0")}`;
}

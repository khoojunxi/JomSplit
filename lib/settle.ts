// Who owes whom, across all bills in a room, with as few transfers as possible.

import type { RoomState } from "./types";
import { splitBill, toHome } from "./split";

export interface Transfer {
  from: string;
  to: string;
  cents: number; // room currency
}

/** Positive = others owe this person; negative = this person owes. Room currency cents. */
export function balances(state: RoomState): Record<string, number> {
  const bal: Record<string, number> = {};
  for (const m of state.room.members) bal[m.id] = 0;
  const add = (id: string, v: number) => (bal[id] = (bal[id] ?? 0) + v);

  for (const bill of state.bills) {
    const { shares } = splitBill(bill, state.claims);
    for (const s of shares) {
      if (s.memberId === bill.paidBy) continue; // paying for your own food: no debt
      const owed = toHome(s.totalCents, bill.fxToHome);
      add(s.memberId, -owed);
      add(bill.paidBy, owed);
    }
  }
  for (const p of state.payments) {
    add(p.from, p.cents);
    add(p.to, -p.cents);
  }
  return bal;
}

/**
 * Greedy settle: repeatedly match the person owed the most with the person who owes the most.
 * Never needs more than (people with a balance − 1) transfers, and it skips middle-men:
 * if A owes B and B owes C the same amount, A just pays C.
 */
export function simplify(bal: Record<string, number>): Transfer[] {
  const creditors = Object.entries(bal)
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, v }));
  const debtors = Object.entries(bal)
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, v: -v }));
  const out: Transfer[] = [];
  const byAmount = (a: { id: string; v: number }, b: { id: string; v: number }) => b.v - a.v || a.id.localeCompare(b.id);
  while (creditors.length && debtors.length) {
    creditors.sort(byAmount);
    debtors.sort(byAmount);
    const c = creditors[0];
    const d = debtors[0];
    const amt = Math.min(c.v, d.v);
    if (amt > 0) out.push({ from: d.id, to: c.id, cents: amt });
    c.v -= amt;
    d.v -= amt;
    if (c.v === 0) creditors.shift();
    if (d.v === 0) debtors.shift();
  }
  return out;
}

export function settleUp(state: RoomState): Transfer[] {
  return simplify(balances(state));
}

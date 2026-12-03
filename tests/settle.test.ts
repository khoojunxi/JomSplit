import { describe, expect, it } from "vitest";
import { balances, settleUp, simplify } from "../lib/settle";
import type { Bill, RoomState } from "../lib/types";

const members = ["ali", "mei", "raj", "siti"].map((id) => ({ id, name: id }));

function bill(id: string, paidBy: string, lines: [string, number, string[]][], currency: Bill["currency"] = "MYR", fx = 1): [Bill, Record<string, string[]>] {
  const items = lines.map(([name, cents], i) => ({ id: `i${i}`, name, qty: 1, lineCents: cents }));
  const claims: Record<string, string[]> = {};
  lines.forEach(([, , who], i) => (claims[`${id}:i${i}`] = who));
  const total = items.reduce((a, i) => a + i.lineCents, 0);
  return [
    {
      id,
      title: id,
      paidBy,
      currency,
      fxToHome: fx,
      items,
      charges: { serviceCents: 0, taxCents: 0, roundingCents: 0, otherCents: 0 },
      totalCents: total,
      createdAt: "2026-12-03T00:00:00Z",
    },
    claims,
  ];
}

function state(bills: [Bill, Record<string, string[]>][], payments: RoomState["payments"] = []): RoomState {
  return {
    room: { id: "r", name: "Supper", currency: "MYR", createdAt: "", members },
    bills: bills.map((b) => b[0]),
    claims: Object.assign({}, ...bills.map((b) => b[1])),
    payments,
  };
}

describe("balances", () => {
  it("the payer is owed what others ate; balances net to zero", () => {
    const s = state([bill("b1", "ali", [["nasi", 1000, ["mei"]], ["teh", 300, ["ali"]], ["roti", 600, ["raj", "mei"]]])]);
    const b = balances(s);
    expect(b).toEqual({ ali: 1600, mei: -1300, raj: -300, siti: 0 });
    expect(Object.values(b).reduce((a, v) => a + v, 0)).toBe(0);
  });
  it("converts foreign bills into the room currency", () => {
    const s = state([bill("b1", "ali", [["ramen", 100000, ["mei"]]], "JPY", 0.03)]); // ¥1000 at 0.03
    expect(balances(s).mei).toBe(-3000);
  });
  it("counts payments already made", () => {
    const s = state([bill("b1", "ali", [["nasi", 1000, ["mei"]]])], [{ id: "p1", from: "mei", to: "ali", cents: 400, paidAt: "" }]);
    expect(balances(s).mei).toBe(-600);
  });
});

describe("simplify", () => {
  it("skips the middle-man: A owes B, B owes C → A pays C", () => {
    expect(simplify({ a: -500, b: 0, c: 500 })).toEqual([{ from: "a", to: "c", cents: 500 }]);
  });
  it("uses at most people − 1 transfers and settles everyone", () => {
    const bal = { ali: 2500, mei: -1000, raj: -900, siti: -600 };
    const t = simplify(bal);
    expect(t.length).toBeLessThanOrEqual(3);
    const after = { ...bal };
    for (const x of t) {
      after[x.from as keyof typeof after] += x.cents;
      after[x.to as keyof typeof after] -= x.cents;
    }
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
  });
  it("is empty when everyone is square", () => {
    expect(simplify({ a: 0, b: 0 })).toEqual([]);
  });
});

describe("settleUp across several bills", () => {
  it("nets bills paid by different people", () => {
    const s = state([
      bill("b1", "ali", [["supper", 2000, ["mei"]]]),
      bill("b2", "mei", [["grab", 1500, ["ali"]]]),
    ]);
    expect(settleUp(s)).toEqual([{ from: "mei", to: "ali", cents: 500 }]);
  });
});

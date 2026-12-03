import { describe, expect, it } from "vitest";
import { allocate, formatMoney, splitBill, toHome } from "../lib/split";
import type { Bill, Claims } from "../lib/types";

// A typical mamak receipt: 4 items, 10% service, 6% SST on (subtotal + service), rounding.
function mamak(): Bill {
  const items = [
    { id: "i1", name: "Roti canai x2", qty: 2, lineCents: 400 },
    { id: "i2", name: "Nasi lemak ayam", qty: 1, lineCents: 1250 },
    { id: "i3", name: "Teh tarik x3", qty: 3, lineCents: 750 },
    { id: "i4", name: "Maggi goreng", qty: 1, lineCents: 900 },
  ];
  const subtotal = 3300;
  const service = 330; // 10%
  const tax = Math.round((subtotal + service) * 0.06); // 218
  const rounding = 2; // to nearest 5 sen
  return {
    id: "b1",
    title: "Mamak supper",
    paidBy: "ali",
    currency: "MYR",
    fxToHome: 1,
    items,
    charges: { serviceCents: service, taxCents: tax, roundingCents: rounding, otherCents: 0 },
    totalCents: subtotal + service + tax + rounding,
    createdAt: "2026-12-03T00:00:00Z",
  };
}

const allClaimed: Claims = {
  "b1:i1": ["ali", "mei"], // shared roti
  "b1:i2": ["mei"],
  "b1:i3": ["ali", "mei", "raj"], // 3 teh tarik
  "b1:i4": ["raj"],
};

describe("allocate", () => {
  it("splits cents exactly, with leftovers to the biggest remainders", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(1000, [1, 3])).toEqual([250, 750]);
    expect(allocate(7, [1, 1])).toEqual([4, 3]);
    expect(allocate(-5, [1, 1])).toEqual([-3, -2]);
    expect(allocate(50, [0, 0])).toEqual([0, 0]);
  });
  it("always sums to the total", () => {
    for (const total of [1, 99, 218, 3850, -13]) {
      const parts = allocate(total, [3, 7, 11, 2]);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });
});

describe("splitBill", () => {
  it("shares add up to the receipt total exactly", () => {
    const bill = mamak();
    const s = splitBill(bill, allClaimed);
    expect(s.unclaimed).toEqual([]);
    expect(s.mismatchCents).toBe(0);
    expect(s.shares.reduce((a, p) => a + p.totalCents, 0)).toBe(bill.totalCents);
  });
  it("splits a shared item evenly and charges in proportion to what you ate", () => {
    const s = splitBill(mamak(), allClaimed);
    const mei = s.shares.find((p) => p.memberId === "mei")!;
    // mei: half roti (200) + nasi lemak (1250) + one teh tarik (250) = 1700
    expect(mei.itemsCents).toBe(1700);
    // her service share is 1700/3300 of 330 ≈ 170
    expect(mei.serviceCents).toBe(170);
    expect(mei.lines.find((l) => l.itemId === "i1")?.sharedWith).toBe(2);
  });
  it("lists unclaimed items and leaves their share unassigned", () => {
    const bill = mamak();
    const s = splitBill(bill, { "b1:i2": ["mei"] });
    expect(s.unclaimed.map((u) => u.itemId)).toEqual(["i1", "i3", "i4"]);
    const mei = s.shares[0];
    expect(mei.itemsCents).toBe(1250);
    expect(mei.totalCents).toBeLessThan(bill.totalCents);
    // 1250/3300 of the whole bill ≈ RM14.58
    expect(Math.abs(mei.totalCents - Math.round((bill.totalCents * 1250) / 3300))).toBeLessThanOrEqual(1);
  });
  it("absorbs discounts and a receipt that doesn't add up, so totals still match", () => {
    const bill = mamak();
    bill.charges.otherCents = -500; // RM5 voucher
    bill.totalCents -= 500;
    const s = splitBill(bill, allClaimed);
    expect(s.shares.reduce((a, p) => a + p.totalCents, 0)).toBe(bill.totalCents);

    const off = mamak();
    off.totalCents += 7; // AI misread the total by 7 sen
    const s2 = splitBill(off, allClaimed);
    expect(s2.mismatchCents).toBe(-7);
    expect(s2.shares.reduce((a, p) => a + p.totalCents, 0)).toBe(off.totalCents);
  });
  it("ignores duplicate claims", () => {
    const s = splitBill(mamak(), { ...allClaimed, "b1:i2": ["mei", "mei"] });
    expect(s.shares.find((p) => p.memberId === "mei")!.itemsCents).toBe(1700);
  });
});

describe("money helpers", () => {
  it("converts currency and formats money", () => {
    expect(toHome(100000, 0.0301)).toBe(3010); // ¥1,000 → RM30.10
    expect(formatMoney(2450, "MYR")).toBe("RM24.50");
    expect(formatMoney(-5, "MYR")).toBe("-RM0.05");
    expect(formatMoney(120000, "JPY")).toBe("¥1,200");
  });
});

import { describe, expect, it } from "vitest";
import { ReceiptAI, toDraft } from "../lib/receipt";

const good = {
  merchant: "Restoran Ali Maju",
  currency: "RM",
  items: [
    { name: "Nasi Lemak Ayam", qty: 1, lineTotal: 12.5 },
    { name: "Teh Tarik", qty: 3, lineTotal: 7.5 },
    { name: "Roti Canai", qty: 2, lineTotal: "4.00" },
    { name: "Maggi Goreng", lineTotal: 9 },
  ],
  subtotal: 33,
  serviceCharge: 3.3,
  tax: 2.18,
  rounding: 0.02,
  total: 38.5,
};

describe("receipt → draft", () => {
  it("converts to cents and keeps the receipt's charges", () => {
    const d = toDraft(ReceiptAI.parse(good), "MYR");
    expect(d.title).toBe("Restoran Ali Maju");
    expect(d.currency).toBe("MYR");
    expect(d.items).toEqual([
      { name: "Nasi Lemak Ayam", qty: 1, lineCents: 1250 },
      { name: "Teh Tarik", qty: 3, lineCents: 750 },
      { name: "Roti Canai", qty: 2, lineCents: 400 },
      { name: "Maggi Goreng", qty: 1, lineCents: 900 },
    ]);
    expect(d.charges).toEqual({ serviceCents: 330, taxCents: 218, roundingCents: 2, otherCents: 0 });
    expect(d.totalCents).toBe(3850);
    expect(d.warnings).toEqual([]);
  });

  it("warns when an item is missing", () => {
    const d = toDraft(ReceiptAI.parse({ ...good, items: good.items.slice(0, 3) }), "MYR");
    expect(d.warnings.length).toBe(2);
    expect(d.warnings[0]).toContain("subtotal is 33.00");
  });

  it("treats discounts as money off and understands currency symbols", () => {
    const d = toDraft(ReceiptAI.parse({ ...good, currency: "¥", discount: 5, total: 33.5 }), "MYR");
    expect(d.currency).toBe("JPY");
    expect(d.charges.otherCents).toBe(-500);
    expect(d.warnings).toEqual([]);
  });

  it("falls back to the room currency and a default title", () => {
    const d = toDraft(ReceiptAI.parse({ items: [{ name: "Latte", lineTotal: 14 }], total: 14 }), "SGD");
    expect(d.currency).toBe("SGD");
    expect(d.title).toBe("Receipt");
  });

  it("rejects nonsense", () => {
    expect(ReceiptAI.safeParse({ items: "lots", total: "?" }).success).toBe(false);
  });
});

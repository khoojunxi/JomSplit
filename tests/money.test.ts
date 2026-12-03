import { describe, expect, it } from "vitest";
import { computeCharges, parseMoney, roundingTo5Sen } from "../lib/money";

describe("parseMoney", () => {
  it("reads what people type", () => {
    expect(parseMoney("12.5")).toBe(1250);
    expect(parseMoney("RM 3")).toBe(300);
    expect(parseMoney("1,200")).toBe(120000);
    expect(parseMoney("0.05")).toBe(5);
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("abc")).toBeNull();
  });
});

describe("computeCharges", () => {
  it("10% service then 6% SST on subtotal + service", () => {
    expect(computeCharges(3300, 10, 6)).toEqual({ serviceCents: 330, taxCents: 218, totalCents: 3848 });
  });
  it("SST on the subtotal only", () => {
    expect(computeCharges(3300, 10, 6, false)).toEqual({ serviceCents: 330, taxCents: 198, totalCents: 3828 });
  });
  it("no charges at a plain mamak", () => {
    expect(computeCharges(2150, 0, 0)).toEqual({ serviceCents: 0, taxCents: 0, totalCents: 2150 });
  });
});

describe("roundingTo5Sen", () => {
  it("rounds to the nearest 5 sen", () => {
    expect(roundingTo5Sen(3848)).toBe(2); // 38.48 → 38.50
    expect(roundingTo5Sen(3847)).toBe(-2); // 38.47 → 38.45
    expect(roundingTo5Sen(3843)).toBe(2); // 38.43 → 38.45
    expect(roundingTo5Sen(3842)).toBe(-2); // 38.42 → 38.40
    expect(roundingTo5Sen(3845)).toBe(0);
  });
});

// Money input helpers for typing in a bill by hand.

/** "12.5" → 1250, "RM 3" → 300, "1,200" → 120000. Invalid → null. */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/[^0-9.\-]/g, "");
  if (!clean || clean === "." || clean === "-") return null;
  const n = Number(clean);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

/**
 * Malaysian restaurant charges: service charge on the subtotal, then SST.
 * Many restaurants charge SST on (subtotal + service); some only on the subtotal.
 */
export function computeCharges(subtotalCents: number, servicePct: number, sstPct: number, sstOnService = true) {
  const serviceCents = Math.round((subtotalCents * servicePct) / 100);
  const taxBase = subtotalCents + (sstOnService ? serviceCents : 0);
  const taxCents = Math.round((taxBase * sstPct) / 100);
  return { serviceCents, taxCents, totalCents: subtotalCents + serviceCents + taxCents };
}

/** Malaysia's cash rounding: to the nearest 5 sen. Returns the rounding adjustment. */
export function roundingTo5Sen(totalCents: number): number {
  const r = totalCents % 5;
  if (r === 0) return 0;
  return r <= 2 ? -r : 5 - r;
}

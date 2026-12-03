// POST /api/room/[id]/claims { billId, itemId, memberId, on } → tap / untap an item you shared
import { getRoomState, setClaim } from "@/lib/db";
import { body, fail } from "@/lib/http";
import { Claim } from "@/lib/schemas";

export async function POST(request: Request, ctx: RouteContext<"/api/room/[id]/claims">) {
  const { id } = await ctx.params;
  const b = await body(request, Claim);
  if ("error" in b) return b.error;
  const state = await getRoomState(id);
  const bill = state?.bills.find((x) => x.id === b.data.billId);
  if (!state || !bill || !bill.items.some((i) => i.id === b.data.itemId)) return fail("Not found", 404);
  if (!state.room.members.some((m) => m.id === b.data.memberId)) return fail("Unknown person");
  await setClaim(id, b.data.billId, b.data.itemId, b.data.memberId, b.data.on);
  return Response.json({ ok: true });
}

// POST   /api/room/[id]/payments { from, to, cents, proofImage? } → "I've paid"
// DELETE /api/room/[id]/payments?paymentId=…                       → undo
import type { NextRequest } from "next/server";
import { deletePayment, getRoomState, newId, savePayment } from "@/lib/db";
import { body, fail } from "@/lib/http";
import { NewPayment } from "@/lib/schemas";

export async function POST(request: Request, ctx: RouteContext<"/api/room/[id]/payments">) {
  const { id } = await ctx.params;
  const b = await body(request, NewPayment);
  if ("error" in b) return b.error;
  const state = await getRoomState(id);
  if (!state) return fail("Room not found", 404);
  const ids = new Set(state.room.members.map((m) => m.id));
  if (!ids.has(b.data.from) || !ids.has(b.data.to) || b.data.from === b.data.to) return fail("Unknown people");
  const payment = { ...b.data, id: newId(8), paidAt: new Date().toISOString() };
  await savePayment(id, payment);
  return Response.json({ payment });
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/room/[id]/payments">) {
  const { id } = await ctx.params;
  const paymentId = request.nextUrl.searchParams.get("paymentId");
  if (!paymentId) return fail("paymentId is required");
  await deletePayment(id, paymentId);
  return Response.json({ ok: true });
}

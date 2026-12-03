// POST   /api/room/[id]/bills            → add a bill
// DELETE /api/room/[id]/bills?billId=…   → remove a bill
import type { NextRequest } from "next/server";
import { deleteBill, getRoomState, newId, saveBill } from "@/lib/db";
import { body, fail } from "@/lib/http";
import { NewBill } from "@/lib/schemas";
import type { Bill } from "@/lib/types";

export async function POST(request: Request, ctx: RouteContext<"/api/room/[id]/bills">) {
  const { id } = await ctx.params;
  const b = await body(request, NewBill);
  if ("error" in b) return b.error;
  const state = await getRoomState(id);
  if (!state) return fail("Room not found", 404);
  if (!state.room.members.some((m) => m.id === b.data.paidBy)) return fail("Who paid? That person isn't in this room.");
  if (state.bills.length >= 100) return fail("This room has too many bills (100).");
  const bill: Bill = {
    ...b.data,
    id: newId(8),
    items: b.data.items.map((it) => ({ ...it, id: newId(6) })),
    createdAt: new Date().toISOString(),
  };
  await saveBill(id, bill);
  return Response.json({ bill });
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/room/[id]/bills">) {
  const { id } = await ctx.params;
  const billId = request.nextUrl.searchParams.get("billId");
  if (!billId) return fail("billId is required");
  await deleteBill(id, billId);
  return Response.json({ ok: true });
}

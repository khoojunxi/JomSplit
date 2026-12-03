// POST  /api/room/[id]/members { name }               → join the room
// PATCH /api/room/[id]/members { id, name?, payInfo? } → update your name / DuitNow-TNG details
import { getRoomState, newId, saveMember } from "@/lib/db";
import { body, fail } from "@/lib/http";
import { AddMember, UpdateMember } from "@/lib/schemas";

export async function POST(request: Request, ctx: RouteContext<"/api/room/[id]/members">) {
  const { id } = await ctx.params;
  const b = await body(request, AddMember);
  if ("error" in b) return b.error;
  const state = await getRoomState(id);
  if (!state) return fail("Room not found", 404);
  if (state.room.members.length >= 30) return fail("This room is full (30 people).");
  const existing = state.room.members.find((m) => m.name.toLowerCase() === b.data.name.toLowerCase());
  if (existing) return Response.json({ member: existing });
  const member = { id: newId(8), name: b.data.name, joinedAt: new Date().toISOString() };
  await saveMember(id, member);
  return Response.json({ member });
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/room/[id]/members">) {
  const { id } = await ctx.params;
  const b = await body(request, UpdateMember);
  if ("error" in b) return b.error;
  const state = await getRoomState(id);
  const current = state?.room.members.find((m) => m.id === b.data.id);
  if (!state || !current) return fail("Not found", 404);
  const member = {
    ...current,
    ...(b.data.name ? { name: b.data.name } : {}),
    ...(b.data.payInfo ? { payInfo: b.data.payInfo } : {}),
  };
  await saveMember(id, member);
  return Response.json({ member });
}

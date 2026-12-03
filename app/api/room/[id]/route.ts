// GET /api/room/[id] → the whole room (members, bills, claims, payments). Polled every few seconds.
import { getRoomState } from "@/lib/db";
import { fail } from "@/lib/http";

export async function GET(_req: Request, ctx: RouteContext<"/api/room/[id]">) {
  const { id } = await ctx.params;
  const state = await getRoomState(id);
  if (!state) return fail("Room not found. Check the link, or it may have expired.", 404);
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}

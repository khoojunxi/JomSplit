// POST /api/room  { name, currency, yourName } → { id, memberId }
import { createRoom, newId } from "@/lib/db";
import { body } from "@/lib/http";
import { CreateRoom } from "@/lib/schemas";

export async function POST(request: Request) {
  const b = await body(request, CreateRoom);
  if ("error" in b) return b.error;
  const id = newId(16);
  const memberId = newId(8);
  const now = new Date().toISOString();
  await createRoom({ id, name: b.data.name, currency: b.data.currency, createdAt: now }, {
    id: memberId,
    name: b.data.yourName,
    joinedAt: now,
  });
  return Response.json({ id, memberId });
}

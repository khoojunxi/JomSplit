// Room storage. SERVER ONLY.
// Upstash Redis when its env vars exist (Vercel adds them when you connect the database),
// otherwise an in-memory store so local dev and tests work with no setup.
// One key/field per fact, so two people tapping at the same time never overwrite each other.

import { Redis } from "@upstash/redis";
import type { Bill, Member, Payment, Room, RoomState } from "./types";

const TTL_SECONDS = 60 * 60 * 24 * 90; // rooms expire after 90 days

interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  hset(key: string, field: string, value: string): Promise<void>;
  hdel(key: string, field: string): Promise<void>;
  hgetall(key: string): Promise<Record<string, string>>;
  expire(key: string): Promise<void>;
}

function upstash(): Store | null {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  const r = new Redis({ url, token, automaticDeserialization: false });
  return {
    get: async (k) => (await r.get<string>(k)) ?? null,
    set: async (k, v) => void (await r.set(k, v, { ex: TTL_SECONDS })),
    hset: async (k, f, v) => void (await r.hset(k, { [f]: v })),
    hdel: async (k, f) => void (await r.hdel(k, f)),
    hgetall: async (k) => ((await r.hgetall<Record<string, string>>(k)) ?? {}) as Record<string, string>,
    expire: async (k) => void (await r.expire(k, TTL_SECONDS)),
  };
}

// Kept on globalThis so it survives hot reloads in `next dev`.
const g = globalThis as unknown as { __kirakiraMem?: Map<string, string | Map<string, string>> };
function memory(): Store {
  const m = (g.__kirakiraMem ??= new Map());
  const hash = (k: string) => {
    let h = m.get(k);
    if (!(h instanceof Map)) {
      h = new Map<string, string>();
      m.set(k, h);
    }
    return h;
  };
  return {
    get: async (k) => {
      const v = m.get(k);
      return typeof v === "string" ? v : null;
    },
    set: async (k, v) => void m.set(k, v),
    hset: async (k, f, v) => void hash(k).set(f, v),
    hdel: async (k, f) => void hash(k).delete(f),
    hgetall: async (k) => Object.fromEntries(hash(k)),
    expire: async () => {},
  };
}

let store: Store | null = null;
const db = () => (store ??= upstash() ?? memory());
export const usingRealDatabase = () => !!(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL);

const K = {
  room: (id: string) => `room:${id}`,
  members: (id: string) => `room:${id}:members`,
  bills: (id: string) => `room:${id}:bills`,
  claims: (id: string) => `room:${id}:claims`,
  payments: (id: string) => `room:${id}:payments`,
};

const parse = <T>(s: string | null | undefined): T | null => {
  if (!s) return null;
  try {
    return (typeof s === "string" ? JSON.parse(s) : s) as T;
  } catch {
    return null;
  }
};

async function touch(id: string) {
  await Promise.all(Object.values(K).map((k) => db().expire(k(id))));
}

export async function createRoom(room: Omit<Room, "members">, first: Member & { joinedAt?: string }): Promise<void> {
  await db().set(K.room(room.id), JSON.stringify(room));
  await db().hset(K.members(room.id), first.id, JSON.stringify(first));
  await touch(room.id);
}

export async function getRoomState(id: string): Promise<RoomState | null> {
  const meta = parse<Omit<Room, "members">>(await db().get(K.room(id)));
  if (!meta) return null;
  const [members, bills, claimRows, payments] = await Promise.all([
    db().hgetall(K.members(id)),
    db().hgetall(K.bills(id)),
    db().hgetall(K.claims(id)),
    db().hgetall(K.payments(id)),
  ]);
  const byTime = <T extends { createdAt?: string; paidAt?: string }>(a: T, b: T) =>
    (a.createdAt ?? a.paidAt ?? "").localeCompare(b.createdAt ?? b.paidAt ?? "");

  // claims field = `${billId}:${itemId}:${memberId}`
  const claims: Record<string, string[]> = {};
  for (const field of Object.keys(claimRows)) {
    const i = field.lastIndexOf(":");
    const key = field.slice(0, i);
    (claims[key] ??= []).push(field.slice(i + 1));
  }
  return {
    room: {
      ...meta,
      members: Object.values(members)
        .map((v) => parse<Member & { joinedAt?: string }>(v))
        .filter((m): m is Member & { joinedAt?: string } => !!m)
        .sort((a, b) => (a.joinedAt ?? "").localeCompare(b.joinedAt ?? "")),
    },
    bills: Object.values(bills).map((v) => parse<Bill>(v)).filter((b): b is Bill => !!b).sort(byTime),
    claims,
    payments: Object.values(payments).map((v) => parse<Payment>(v)).filter((p): p is Payment => !!p).sort(byTime),
  };
}

export async function saveMember(roomId: string, member: Member & { joinedAt?: string }) {
  await db().hset(K.members(roomId), member.id, JSON.stringify(member));
  await touch(roomId);
}

export async function saveBill(roomId: string, bill: Bill) {
  await db().hset(K.bills(roomId), bill.id, JSON.stringify(bill));
  await touch(roomId);
}

export async function deleteBill(roomId: string, billId: string) {
  await db().hdel(K.bills(roomId), billId);
}

export async function setClaim(roomId: string, billId: string, itemId: string, memberId: string, on: boolean) {
  const field = `${billId}:${itemId}:${memberId}`;
  if (on) await db().hset(K.claims(roomId), field, "1");
  else await db().hdel(K.claims(roomId), field);
}

export async function savePayment(roomId: string, p: Payment) {
  await db().hset(K.payments(roomId), p.id, JSON.stringify(p));
  await touch(roomId);
}

export async function deletePayment(roomId: string, paymentId: string) {
  await db().hdel(K.payments(roomId), paymentId);
}

/** Random, unguessable id (URL-safe). The room link is the only "password". */
export function newId(len = 16): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

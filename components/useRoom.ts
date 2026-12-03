"use client";

import { useCallback, useEffect, useState } from "react";
import type { RoomState } from "@/lib/types";

const POLL_MS = 4000;
const meKey = (roomId: string) => `kirakira:me:${roomId}`;

export function loadMe(roomId: string): string | null {
  try {
    return localStorage.getItem(meKey(roomId));
  } catch {
    return null;
  }
}

export function saveMe(roomId: string, memberId: string | null) {
  try {
    if (memberId) localStorage.setItem(meKey(roomId), memberId);
    else localStorage.removeItem(meKey(roomId));
  } catch {
    /* private mode: you'll just pick your name again next time */
  }
}

/** Loads a room and keeps it fresh (polls every few seconds while the page is visible). */
export function useRoom(roomId: string) {
  const [state, setState] = useState<RoomState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [me, setMeState] = useState<string | null>(() => loadMe(roomId));

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/room/${roomId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Couldn't load this room.");
        return;
      }
      setState(data as RoomState);
      setError(null);
    } catch {
      setError("You seem to be offline. Retrying…");
    }
  }, [roomId]);

  useEffect(() => {
    let stop = false;
    const tick = () => {
      if (!stop && document.visibilityState === "visible") void refresh();
    };
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stop = true;
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [refresh]);

  const setMe = (id: string | null) => {
    saveMe(roomId, id);
    setMeState(id);
  };

  // If "me" was removed from the room, forget it.
  const meValid = me && state?.room.members.some((m) => m.id === me) ? me : state ? null : me;

  return { state, error, refresh, me: meValid, setMe };
}

export async function api<T = unknown>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? "POST",
    headers: { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Something went wrong. Please try again.");
  return data as T;
}

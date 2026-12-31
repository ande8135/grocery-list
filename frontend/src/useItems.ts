import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";
import type { Item } from "./types";

const POLL_MS = 5000;

export type Status = "loading" | "ready" | "error";

function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function capitalize(name: string): string {
  return name.charAt(0).toLocaleUpperCase() + name.slice(1);
}

/**
 * Items state with optimistic updates and light polling so everyone in the
 * family sees changes within a few seconds. Polling is paused while a write is
 * in flight so a stale response can't overwrite an optimistic change.
 */
export function useItems(hid: string, lid: string, maxItems: number) {
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  /** Why the last change was refused, e.g. the list is full. */
  const [notice, setNotice] = useState<string | null>(null);
  // Dictation adds several items at once; sending them one at a time avoids them contending server-side.
  const addQueue = useRef<Promise<unknown>>(Promise.resolve());
  const inflight = useRef(0);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const key = `${hid}/${lid}`;
  const keyRef = useRef(key);
  keyRef.current = key;

  // Switching lists: show the skeleton until the new list arrives.
  useEffect(() => {
    setItems([]);
    setStatus("loading");
  }, [key]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const refresh = useCallback(async () => {
    if (inflight.current > 0) return;
    const requested = `${hid}/${lid}`;
    try {
      const next = await api.items(hid, lid);
      if (inflight.current > 0 || keyRef.current !== requested) return;
      setItems(next);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [hid, lid]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [refresh]);

  const mutate = useCallback(
    async (optimistic: (prev: Item[]) => Item[], request: () => Promise<unknown>) => {
      inflight.current++;
      // Updated here, not just on the next render, so several adds in one go see each other.
      itemsRef.current = optimistic(itemsRef.current);
      setItems(itemsRef.current);
      try {
        await request();
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) setNotice(err.message);
        else setStatus("error");
      } finally {
        inflight.current--;
        // Reconcile with the server (this also rolls back a failed write).
        if (inflight.current === 0) void refresh();
      }
    },
    [refresh],
  );

  const setChecked = useCallback(
    (id: string, checked: boolean) => {
      const now = new Date().toISOString();
      return mutate(
        (prev) => prev.map((i) => (i.id === id ? { ...i, checked, updatedAt: now } : i)),
        () => api.setChecked(hid, lid, id, checked),
      );
    },
    [mutate, hid, lid],
  );

  /** False when the list is full, so the caller can keep what was typed. */
  const add = useCallback(
    (rawName: string): boolean => {
      const name = capitalize(rawName.replace(/\s+/g, " ").trim());
      if (!name) return true;
      const existing = itemsRef.current.find((i) => i.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        // Already on the list: no duplicate. If it was in the cart, put it back on the list.
        if (existing.checked) void setChecked(existing.id, false);
        return true;
      }
      if (itemsRef.current.length >= maxItems) {
        setNotice(`This list is full (${maxItems} items). Clear checked items to make room.`);
        return false;
      }
      const id = newId();
      const now = new Date().toISOString();
      void mutate(
        (prev) => [...prev, { id, name, checked: false, createdAt: now, updatedAt: now }],
        () => {
          const sent = addQueue.current.then(() => api.addItem(hid, lid, id, name));
          addQueue.current = sent.catch(() => {});
          return sent;
        },
      );
      return true;
    },
    [mutate, setChecked, hid, lid, maxItems],
  );

  const toggle = useCallback(
    (id: string) => {
      const item = itemsRef.current.find((i) => i.id === id);
      if (item) void setChecked(id, !item.checked);
    },
    [setChecked],
  );

  const remove = useCallback(
    (id: string) =>
      void mutate(
        (prev) => prev.filter((i) => i.id !== id),
        () => api.removeItem(hid, lid, id),
      ),
    [mutate, hid, lid],
  );

  const clearChecked = useCallback(
    () =>
      void mutate(
        (prev) => prev.filter((i) => !i.checked),
        () => api.clearChecked(hid, lid),
      ),
    [mutate, hid, lid],
  );

  return { items, status, notice, add, toggle, remove, clearChecked };
}

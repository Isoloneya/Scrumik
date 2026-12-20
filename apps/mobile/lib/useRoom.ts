import { useState, useEffect, useCallback, useRef } from "react";
import type { Room } from "@scrumik/shared";
import { db } from "./session";
import { AppState } from "react-native";
export function useRoom(code: string) {
  const [room, setRoom] = useState<Room | null>(),
    [offline, setOffline] = useState(false);
  const version = useRef(0);
  const refresh = useCallback(async () => {
    if (!db) return;
    const seq = ++version.current;
    try {
      const { data, error } = await db.rpc("sync_room", { code, web: false });
      if (seq !== version.current) return;
      if (error) throw error;
      setRoom(data);
      setOffline(false);
    } catch {
      if (seq === version.current) setOffline(true);
    }
  }, [code]);
  useEffect(() => {
    void refresh();
    const interval = setInterval(() => {
      if (AppState.currentState === "active") void refresh();
    }, 10000);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => {
      version.current++;
      clearInterval(interval);
      listener.remove();
    };
  }, [refresh]);
  const id = room?.id;
  useEffect(() => {
    const client = db;
    if (!id || !client) return;
    const channel = client
      .channel("room:" + id, {
        config: { postgres_changes_options: { wait: true } },
      })
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "rooms",
          filter: "id=eq." + id,
        },
        refresh,
      )
      .subscribe((s) => {
        if (s === "SUBSCRIBED") void refresh();
      });
    return () => {
      void client.removeChannel(channel);
    };
  }, [id, refresh]);
  return { room, refresh, offline };
}

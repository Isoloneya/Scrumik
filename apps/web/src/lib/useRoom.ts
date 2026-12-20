import { useEffect, useState, useCallback, useRef } from "react";
import { client, local, rpc } from "./api";
import type { Estimate } from "@scrumik/shared";
import type { Room } from "@scrumik/shared";
export function useRoom(code: string) {
  return useRoomData<Room>(code, "sync_room");
}
export function useHistory(code: string) {
  return useRoomData<{ id: string; name: string; entries: Estimate[] }>(
    code,
    "room_history",
  );
}
function useRoomData<T extends { id: string }>(code: string, method: string) {
  const [room, setRoom] = useState<T>(),
    [offline, setOffline] = useState(false);
  const seq = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++seq.current;
    try {
      const data = await rpc<T | null>(
        method,
        method === "sync_room" ? { code, web: true } : { code },
      );
      if (request !== seq.current) return;
      if (!data) {
        location.replace("/?missing=1&code=" + encodeURIComponent(code));
        return;
      }
      setRoom(data);
      setOffline(false);
    } catch {
      if (request === seq.current) setOffline(true);
    }
  }, [code, method]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>,
      active = true;
    async function poll() {
      await refresh();
      if (active) timer = setTimeout(poll, local ? 1200 : 12000);
    }
    void poll();
    const disconnected = () => {
      seq.current++;
      setOffline(true);
    };
    window.addEventListener("offline", disconnected);
    window.addEventListener("online", refresh);
    return () => {
      active = false;
      seq.current++;
      clearTimeout(timer);
      window.removeEventListener("offline", disconnected);
      window.removeEventListener("online", refresh);
    };
  }, [refresh]);
  const id = room?.id;
  useEffect(() => {
    const db = client;
    if (!id || !db) return;
    const channel = db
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
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void refresh();
      });
    return () => {
      void db.removeChannel(channel);
    };
  }, [id, refresh]);
  return { room, offline, refresh };
}

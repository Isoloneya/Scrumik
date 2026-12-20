import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { setTimeout as sleep } from "node:timers/promises";

// Hosted checks use anonymous sessions and remove only the room created below.
const hosted = process.argv.includes("--hosted");
const status = hosted
  ? {
      API_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    }
  : JSON.parse(
      execFileSync(
        process.execPath,
        ["node_modules/supabase/dist/supabase.js", "status", "-o", "json"],
        { encoding: "utf8" },
      ),
    );
const url = status.API_URL;
if (!hosted) assert.equal(new URL(url).hostname, "127.0.0.1");
const key = status.PUBLISHABLE_KEY || status.ANON_KEY;
const make = () =>
  createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
const host = make(),
  guest = make();
async function call(client, name, args) {
  const { data, error } = await client.rpc(name, args);
  if (error) throw Error(name + " " + error.message);
  return data;
}
let id;
try {
  if (hosted) assert.ifError((await host.auth.signInAnonymously()).error);
  else {
    const account = {
      email: "qa-" + crypto.randomUUID() + "@example.com",
      password: crypto.randomUUID(),
    };
    assert.ifError((await host.auth.signUp(account)).error);
    assert.ifError((await host.auth.signOut()).error);
    assert.ifError((await host.auth.signInWithPassword(account)).error);
  }
  assert.ifError((await guest.auth.signInAnonymously()).error);
  const code = await call(host, "create_room", {
    name: "AC-14",
    deck: ["3", "5"],
    display_name: "Host",
  });
  id = (await call(host, "sync_room", { code, web: true })).id;
  assert.equal(await call(guest, "room_state", { code }), null);
  await call(guest, "join_room", { code, display_name: "Guest" });
  const round_id = await call(host, "start_round", {
    room_id: id,
    title: "QA",
  });
  let update;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("Realtime subscription timeout")),
      40000,
    );
    host
      .channel("room:" + id, {
        config: { postgres_changes_options: { wait: true } },
      })
      .on(
        "postgres_changes",
        {
          schema: "public",
          table: "rooms",
          event: "UPDATE",
          filter: "id=eq." + id,
        },
        (e) => {
          update = e.new;
        },
      )
      .subscribe((s, error) => {
        if (s === "SUBSCRIBED") {
          clearTimeout(timer);
          resolve();
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
          clearTimeout(timer);
          reject(error || Error(s));
        }
      });
  });
  await call(guest, "cast_vote", { round_id, value: "5" });
  for (let i = 0; i < 100 && !update; i++) await sleep(100);
  assert.equal(update?.id, id, "Missing Realtime notification");
  assert.equal("value" in update, false);
  const votes = async () => {
    const { data, error } = await host
      .from("votes")
      .select("value")
      .eq("round_id", round_id);
    assert.ifError(error);
    return data;
  };
  assert.deepEqual(await votes(), []);
  await call(host, "reveal_round", { round_id });
  assert.deepEqual(await votes(), [{ value: "5" }]);
  console.log(
    "PASS",
    hosted ? "hosted" : "local email",
    "anonymous sign-in, RPC, Realtime, RLS, reveal",
  );
} finally {
  await host.removeAllChannels();
  if (id)
    await call(host, "manage_room", { room_id: id, action: "delete_room" });
  await Promise.all([host.auth.signOut(), guest.auth.signOut()]);
}

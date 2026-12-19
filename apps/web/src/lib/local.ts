import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
export async function localDatabase(root: string) {
  const db = new PGlite();
  await db.exec(`create role authenticated; create role anon;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select current_setting('app.uid')::uuid $$;
 grant usage on schema auth to authenticated;
 create publication supabase_realtime;`);
  const dir = root + "/supabase/migrations";
  for (const file of (await readdir(dir))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(await readFile(dir + "/" + file, "utf8"));
  return db;
}
const calls = new Map([
  ["create_masked_room", "create_masked_room($1,$2)"],
  ["sync_room", "sync_room($1,$2)"],
  ["manage_room", "manage_room($1,$2,$3,$4)"],
  ["list_rounds", "list_rounds($1)"],
  ["my_rooms", "my_rooms()"],
  ["create_room", "create_room($1,$2,$3)"],
  ["join_room", "join_room($1,$2)"],
  ["room_state", "room_state($1)"],
  ["room_history", "room_history($1)"],
  ["finalize_round", "finalize_round($1,$2)"],
  ["cast_vote", "cast_vote($1,$2)"],
  ["start_round", "start_round($1,$2,$3)"],
  ["reveal_round", "reveal_round($1)"],
]);
export async function localQuery(
  db: PGlite,
  id: string,
  method: string,
  args: unknown[],
) {
  const call = calls.get(method);
  if (!call) throw Error("UNKNOWN_METHOD");
  return asUser(db, id, "select public." + call + " as result", args);
}
export async function asUser(
  db: PGlite,
  id: string,
  sql: string,
  args: unknown[] = [],
) {
  return db.transaction(async (tx) => {
    await tx.query("insert into auth.users values($1) on conflict do nothing", [
      id,
    ]);
    await tx.query("select set_config('app.uid',$1,true)", [id]);
    await tx.exec("set local role authenticated");
    return (await tx.query<{ result: unknown }>(sql, args)).rows[0]?.result;
  });
}

import test from "node:test";
import assert from "node:assert/strict";
import { localDatabase, localQuery, asUser } from "../apps/web/src/lib/local";
import type { Room } from "@scrumik/shared";
test("masked membership, presence, handoff and scoped deletion", async (t) => {
  const db = await localDatabase(process.cwd());
  t.after(() => db.close());
  const [a, b, c] = Array.from({ length: 3 }, () => crypto.randomUUID());
  const call = (id: string, method: string, ...args: unknown[]) =>
    localQuery(db, id, method, args);
  const code = await call(a, "create_masked_room", "Alpha", ["1", "2"]);
  const sync = async (id: string, web = true) =>
    (await call(id, "sync_room", code, web)) as Room;
  const { id } = await sync(a);
  const manage = (
    who: string,
    action: string,
    seat: number | null = null,
    round: unknown = null,
  ) => call(who, "manage_room", id, action, seat, round);
  assert.equal(await sync(c), null);
  await call(b, "join_room", code, "Ірина");
  await call(b, "join_room", code, "Інше ім’я");
  const snapshot = await sync(b, false);
  assert.deepEqual(
    snapshot.players.map((p) => p.name),
    ["Учасник 1", "Учасник 2"],
  );
  assert.ok(snapshot.players.every((p) => p.online));
  assert.equal(
    await asUser(
      db,
      a,
      "select display_name as result from participants where seat=2",
    ),
    "Учасник 2",
  );
  await assert.rejects(manage(a, "transfer", 2), /HOST_UNAVAILABLE/);
  await sync(b);
  await db.exec(
    "update participants set seen_at=now()-interval '1 minute',web_at=now()-interval '1 minute' where seat=2",
  );
  assert.equal((await sync(a)).players[1].online, false);
  await assert.rejects(manage(a, "transfer", 2), /HOST_UNAVAILABLE/);
  await sync(b);
  const r = await call(a, "start_round", id, "one", "");
  await call(a, "cast_vote", r, "1");
  await assert.rejects(manage(b, "delete_room"), /HOST_ONLY/);
  await assert.rejects(manage(c, "transfer", 2), /HOST_ONLY/);
  await assert.rejects(manage(a, "transfer", 1), /HOST_UNAVAILABLE/);
  await manage(a, "transfer", 2);
  assert.equal((await sync(a)).host, false);
  assert.equal((await sync(b)).host, true);
  assert.equal((await sync(b)).players[0].value, null);
  await assert.rejects(call(a, "reveal_round", r), /CANNOT_REVEAL/);
  await assert.rejects(manage(a, "delete_round", null, r), /HOST_ONLY/);
  await call(b, "reveal_round", r);
  assert.deepEqual(await call(a, "list_rounds", id), []);
  assert.equal(((await call(b, "list_rounds", id)) as unknown[]).length, 1);
  const other = await call(c, "create_room", "Other", ["3", "5"], "C");
  const otherId = ((await call(c, "room_state", other)) as Room).id;
  const foreign = await call(c, "start_round", otherId, "other", "");
  await assert.rejects(manage(b, "delete_round", null, foreign), /NO_ROUND/);
  await manage(b, "delete_round", null, r);
  assert.equal((await sync(b)).round, null);
  assert.equal((await db.query("select * from votes")).rows.length, 0);
  const last = await call(b, "start_round", id, "two", "");
  await call(a, "cast_vote", last, "1");
  await manage(b, "delete_room");
  assert.equal(await sync(a), null);
  assert.equal((await db.query("select * from votes")).rows.length, 0);
  assert.equal((await db.query("select * from participants")).rows.length, 1);
  assert.equal((await db.query("select * from rounds")).rows.length, 1);
});

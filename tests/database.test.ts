import test from "node:test";
import assert from "node:assert/strict";
import { asUser, localDatabase, localQuery } from "../apps/web/src/lib/local";
test("room privacy, permissions, revoting and reveal", async (t) => {
  const db = await localDatabase(process.cwd());
  t.after(() => db.close());
  const host = crypto.randomUUID(),
    guest = crypto.randomUUID(),
    other = crypto.randomUUID();
  const rpc = (id: string, method: string, ...args: unknown[]) =>
    localQuery(db, id, method, args);
  const count = (id: string) =>
    asUser(db, id, "select count(*)::int as result from votes");
  const code = await rpc(host, "create_room", "Team", ["1", "2"], "H");
  assert.match(String(code), /^[A-Z0-9]{6}$/);
  await rpc(guest, "join_room", code, "G");
  assert.deepEqual(await rpc(host, "my_rooms"), [{ name: "Team", code }]);
  assert.deepEqual(await rpc(guest, "my_rooms"), []);
  const room = (await rpc(host, "room_state", code)) as { id: string };
  assert.equal(await rpc(other, "room_state", code), null);
  await assert.rejects(
    rpc(guest, "start_round", room.id, "task", ""),
    /HOST_ONLY/,
  );
  const round = await rpc(host, "start_round", room.id, "task", "");
  const finalize = (id: string, value: string) =>
    rpc(id, "finalize_round", round, value);
  await assert.rejects(finalize(host, "1"), /CANNOT_FINALIZE/);
  await assert.rejects(rpc(other, "cast_vote", round, "1"), /NOT_MEMBER/);
  await assert.rejects(rpc(guest, "cast_vote", round, "3"), /BAD_CARD/);
  await rpc(guest, "cast_vote", round, "1");
  await rpc(guest, "cast_vote", round, "2");
  assert.equal(await count(host), 0);
  assert.equal(await count(guest), 1);
  const state = async () =>
    (await rpc(host, "room_state", code)) as {
      players: { value: string | null; voted: boolean }[];
    };
  const before = (await state()).players[1];
  assert.equal(before.voted, true);
  assert.equal(before.value, null);
  await assert.rejects(rpc(guest, "reveal_round", round), /CANNOT_REVEAL/);
  await rpc(host, "reveal_round", round);
  await assert.rejects(finalize(guest, "1"), /HOST_ONLY/);
  await assert.rejects(finalize(host, "3"), /BAD_CARD/);
  await finalize(host, "2");
  await assert.rejects(finalize(host, "1"), /CANNOT_FINALIZE/);
  assert.equal(await rpc(other, "room_history", code), null);
  const history = async () =>
    (await rpc(guest, "room_history", code)) as {
      entries: { final_estimate: string }[];
    };
  assert.equal((await history()).entries[0].final_estimate, "2");
  assert.equal((await state()).players[1].value, "2");
  assert.equal(await count(host), 1);
  assert.equal(await count(other), 0);
  await assert.rejects(rpc(guest, "cast_vote", round, "1"), /ROUND_CLOSED/);
  await assert.rejects(
    asUser(db, guest, "delete from votes"),
    /permission denied/,
  );
  const abandoned = await rpc(host, "start_round", room.id, "retry", "");
  await rpc(host, "reveal_round", abandoned);
  await rpc(host, "start_round", room.id, "retry", "");
  await assert.rejects(
    rpc(host, "finalize_round", abandoned, "1"),
    /CANNOT_FINALIZE/,
  );
  assert.equal((await history()).entries.length, 1);
  for (let i = 0; i < 12; i++)
    assert.equal(await rpc(other, "join_room", "------", "O"), null);
  await assert.rejects(rpc(other, "join_room", code, "O"), /RATE_LIMIT/);
});

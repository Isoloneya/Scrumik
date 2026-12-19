import test from "node:test";
import assert from "node:assert/strict";
import { stats, join, task, create } from "@scrumik/shared";
test("numeric sorting and abstentions", () => {
  assert.deepEqual(stats(["13", "?", "2", "0", "5"]), {
    mean: 5,
    median: 3.5,
    consensus: false,
  });
  assert.equal(stats(["13", "1", "3"]).median, 3);
});
test("consensus requires two matching estimates", () => {
  for (const votes of [[], ["?", "?"], ["S"], ["S", "M"]])
    assert.deepEqual(stats(votes), {
      mean: null,
      median: null,
      consensus: false,
    });
  assert.ok(stats(["XL", "XL"]).consensus);
});
test("validate room and task forms", () => {
  assert.equal(
    join.parse({ code: " a1b2c3 ", display_name: " A " }).code,
    "A1B2C3",
  );
  assert.ok(!join.safeParse({ code: "12345!", display_name: " " }).success);
  assert.ok(
    !create.safeParse({ name: "test", display_name: "a", deck: ["1", "1"] })
      .success,
  );
  for (const ticket_url of [
    "javascript:alert(1)",
    "https://",
    "ftp://example.com",
  ])
    assert.ok(!task.safeParse({ title: "x", ticket_url }).success);
});
import { historyCsv } from "@scrumik/shared";
test("CSV preserves quoted multiline fields and neutralizes spreadsheet formulas", () => {
  const csv = historyCsv([
    {
      id: "x",
      title: '=A1,"тест"\nрядок',
      ticket_url: null,
      final_estimate: "+1",
      finalized_at: "2026-01-01T00:00:00Z",
    },
  ]);
  assert.ok(csv.startsWith("\ufeff"));
  assert.ok(
    csv.endsWith(
      `"'=A1,""тест""\nрядок","","'+1","2026-01-01T00:00:00.000Z"\r\n`,
    ),
  );
});

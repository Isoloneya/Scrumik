import { NextRequest, NextResponse } from "next/server";
import { localDatabase, localQuery } from "../../../lib/local";
import path from "node:path";
const fields = new Map([
  ["create_masked_room", ["name", "deck"]],
  ["sync_room", ["code", "web"]],
  ["manage_room", ["room_id", "action", "seat", "round_id"]],
  ["list_rounds", ["room_id"]],
  ["my_rooms", []],
  ["create_room", ["name", "deck", "display_name"]],
  ["join_room", ["code", "display_name"]],
  ["room_state", ["code"]],
  ["room_history", ["code"]],
  ["finalize_round", ["round_id", "estimate"]],
  ["cast_vote", ["round_id", "value"]],
  ["start_round", ["room_id", "title", "ticket_url"]],
  ["reveal_round", ["round_id"]],
]);
const cache = globalThis as typeof globalThis & {
  scrumikV4?: ReturnType<typeof localDatabase>;
  sessions?: Map<string, string>;
};
export async function POST(req: NextRequest) {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    req.headers.get("content-type") !== "application/json" ||
    (req.headers.get("origin") !== req.nextUrl.origin &&
      req.headers.get("origin") !== "http://" + req.headers.get("host"))
  )
    return new Response(null, { status: 403 });
  const sessions = (cache.sessions ??= new Map());
  let token = req.cookies.get("scrumik")?.value;
  if (!token || !sessions.has(token)) {
    token = crypto.randomUUID();
    sessions.set(token, crypto.randomUUID());
  }
  try {
    const { method, args } = await req.json();
    const db = await (cache.scrumikV4 ??= localDatabase(
      path.resolve(process.cwd(), "../.."),
    ));
    const data = await localQuery(
      db,
      sessions.get(token)!,
      method,
      fields.get(method)?.map((k) => args[k] ?? null) ?? [],
    );
    const res = NextResponse.json({ data: data ?? null });
    res.cookies.set("scrumik", token, {
      httpOnly: true,
      sameSite: "strict",
      path: "/",
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "ERROR" },
      { status: 400 },
    );
  }
}

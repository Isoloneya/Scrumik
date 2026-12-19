"use client";
import { use, useState } from "react";
import { task, stats } from "@scrumik/shared";
import { rpc } from "../../../lib/api";
import { useRoom } from "../../../lib/useRoom";
import { QRCodeSVG } from "qrcode.react";
import { RoomControls } from "../../../components/RoomControls";
export default function Page({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const code = use(params).code.toUpperCase();
  const { room, refresh, offline } = useRoom(code);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [invalid, setInvalid] = useState<Record<string, string>>({});
  async function act(method: string, args: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      await rpc(method, args);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Перевірте з’єднання");
    } finally {
      setBusy(false);
    }
  }
  if (!room)
    return <main>{offline ? "Відновлюємо зв’язок…" : "Завантаження…"}</main>;
  const { players, round, host, deck } = room;
  const open = round?.status === "revealed";
  const mine = players.find((p) => p.me)?.value;
  const votes = players.flatMap((p) => (p.value === null ? [] : [p.value]));
  const { mean, median, consensus } = stats(votes);
  const ordered = deck.filter((c) => votes.includes(c) && c !== "?");
  return (
    <main className="room">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h2>{room.name}</h2>
        <a className="history-link ml-auto" href={`/room/${code}/history`}>
          Історія оцінок →
        </a>
        <details className="code relative">
          <summary className="cursor-pointer">
            Код <strong>{code}</strong> · QR
          </summary>
          <div className="absolute right-0 mt-4 bg-white rounded-xl p-4 shadow-lg z-10">
            <QRCodeSVG value={code} size={166} title="QR-код кімнати" />
            <small className="block text-center mt-2">Скануйте в Scrumik</small>
          </div>
        </details>
      </div>
      {offline && <span role="status">Відновлюємо зв’язок…</span>}
      <span role="alert">{error}</span>
      <section className="tabletop">
        <small>
          {round
            ? open
              ? "Результати раунду"
              : "Голосування"
            : "Команда збирається"}
        </small>
        <h2>
          {round?.title ??
            (host ? "Додайте першу задачу" : "Очікуємо на задачу")}
        </h2>
        {round?.ticket_url && (
          <a
            className="underline"
            href={round.ticket_url}
            rel="noreferrer"
            target="_blank"
          >
            Переглянути тікет ↗
          </a>
        )}
        <div className="flex flex-wrap justify-center gap-5 my-7">
          {players.map((p) => (
            <div key={p.seat} className="player">
              <b
                className={
                  open
                    ? "flip " +
                      (ordered.length > 1 &&
                      (p.value === ordered[0] || p.value === ordered.at(-1))
                        ? "edge"
                        : "")
                    : p.voted
                      ? "back"
                      : ""
                }
              >
                {open ? (p.value ?? "—") : p.voted ? "✦" : "···"}
              </b>
              {p.name}
              {p.me ? " (ви)" : ""}
              {p.host ? " ★" : ""}
              <div className="presence" data-online={p.online}>
                {p.online ? "● Онлайн" : "○ Поза мережею"}
              </div>
            </div>
          ))}
        </div>
        {open ? (
          <div className="flex flex-wrap gap-5 justify-center font-bold">
            {mean !== null && (
              <>
                Середнє {+mean.toFixed(2)} · Медіана {median}
              </>
            )}
            {consensus && votes.length === players.length && " ✓ Консенсус"}
            {!votes.length && "Немає голосів"}
          </div>
        ) : (
          round && (
            <div>
              Проголосували {players.filter((p) => p.voted).length} з{" "}
              {players.length}
            </div>
          )
        )}
        {round?.final_estimate && (
          <h3 className="mt-5">Підсумкова оцінка · {round.final_estimate}</h3>
        )}
        {host && open && round && !round.final_estimate && (
          <form
            className="estimate"
            key={round.id}
            onSubmit={(e) => {
              e.preventDefault();
              void act("finalize_round", {
                round_id: round.id,
                estimate: new FormData(e.currentTarget).get("estimate"),
              });
            }}
          >
            <select
              name="estimate"
              aria-label="Підсумкова оцінка"
              required
              defaultValue={
                consensus && votes.length === players.length ? votes[0] : ""
              }
            >
              <option value="" disabled>
                Оберіть оцінку
              </option>
              {deck
                .filter((c) => c !== "?")
                .map((c) => (
                  <option key={c}>{c}</option>
                ))}
            </select>
            <button disabled={busy} className="primary">
              Зберегти оцінку
            </button>
          </form>
        )}
        {host && round && !open && (
          <button
            className="primary mt-4"
            disabled={busy}
            onClick={() => act("reveal_round", { round_id: round.id })}
          >
            Відкрити карти
          </button>
        )}
      </section>
      {round && !open && (
        <section className="text-center">
          <h3>
            {mine
              ? "Ваша карта — " + mine + ". Вибір можна змінити"
              : "Оберіть карту"}
          </h3>
          <div className="flex justify-center flex-wrap gap-3 mt-5">
            {deck.map((value) => (
              <button
                key={value}
                className="card"
                aria-pressed={mine === value}
                disabled={busy || offline}
                onClick={() => act("cast_vote", { round_id: round.id, value })}
              >
                {value}
              </button>
            ))}
          </div>
        </section>
      )}
      {host && (!round || open) && (
        <form
          className="box task"
          key={round?.final_estimate ? "new" : round?.id}
          onSubmit={(e) => {
            e.preventDefault();
            const data = task.safeParse(
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            if (!data.success) {
              setInvalid(
                Object.fromEntries(
                  data.error.issues.map((i) => [i.path[0], i.message]),
                ),
              );
              return;
            }
            setInvalid({});
            void act("start_round", { room_id: room.id, ...data.data });
          }}
        >
          <label>
            Назва задачі
            <input
              name="title"
              placeholder="Наприклад, пошук за назвою"
              defaultValue={round?.final_estimate ? "" : round?.title}
            />
            <span>{invalid.title}</span>
          </label>
          <label>
            Тікет (необов’язково)
            <input
              name="ticket_url"
              placeholder="https://"
              defaultValue={
                round?.final_estimate ? "" : (round?.ticket_url ?? "")
              }
            />
            <span>{invalid.ticket_url}</span>
          </label>
          <button className="primary" disabled={busy}>
            {open && !round?.final_estimate ? "Новий раунд" : "Почати раунд"}
          </button>
        </form>
      )}
      {host && <RoomControls room={room} refresh={refresh} />}
    </main>
  );
}

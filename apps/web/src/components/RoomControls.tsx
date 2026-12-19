"use client";
import { useState, useEffect } from "react";
import type { Room } from "@scrumik/shared";
import { rpc } from "../lib/api";

type RoundInfo = NonNullable<Room["round"]> & { created_at: string };
type Command =
  | { action: "transfer"; seat: number }
  | { action: "delete_round"; round_id: string }
  | { action: "delete_room" };

export function RoomControls({
  room,
  refresh,
}: {
  room: Room;
  refresh: () => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [rounds, setRounds] = useState<RoundInfo[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, reload] = useState(0);
  const [seat, choose] = useState("");
  const candidates = room.players.filter((p) => !p.me && p.can_host);
  const target = candidates.find((p) => String(p.seat) === seat);
  useEffect(() => {
    if (!expanded) return;
    let live = true;
    setRounds(undefined);
    rpc<RoundInfo[]>("list_rounds", { room_id: room.id })
      .then((data) => {
        if (live) setRounds(data);
      })
      .catch(() => {
        if (live) setError("Не вдалося завантажити раунди.");
      });
    return () => {
      live = false;
    };
  }, [
    expanded,
    room.id,
    room.round?.id,
    room.round?.status,
    room.round?.final_estimate,
    revision,
  ]);
  async function run(command: Command, question: string) {
    if (!window.confirm(question)) return;
    setError("");
    setBusy(true);
    try {
      await rpc("manage_room", { room_id: room.id, ...command });
      if (command.action !== "delete_round") {
        location.replace("/rooms");
        return;
      }
      reload((v) => v + 1);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Перевірте з’єднання.");
      await refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="controls">
      <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        Керування кімнатою {expanded ? "−" : "+"}
      </button>
      {expanded && (
        <div className="box mt-4">
          <h3>Передати роль ведучого</h3>
          {candidates.length ? (
            <div className="handoff">
              <select
                aria-label="Новий ведучий"
                value={target ? seat : ""}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">Оберіть учасника</option>
                {candidates.map((p) => (
                  <option key={p.seat} value={p.seat}>
                    {p.name}
                    {room.masked ? "" : " · №" + p.seat}
                  </option>
                ))}
              </select>
              <button
                className="primary"
                disabled={busy || !target}
                onClick={() =>
                  target &&
                  run(
                    { action: "transfer", seat: target.seat },
                    `Передати кімнату учаснику «${target.name}» і вийти? Ви втратите права ведучого. Код кімнати залишиться чинним.`,
                  )
                }
              >
                Передати й вийти
              </button>
            </div>
          ) : (
            <small>
              Щоб прийняти роль, інший учасник має відкрити кімнату в браузері.
            </small>
          )}
          <h3>Раунди</h3>
          {error && <span role="alert">{error}</span>}
          {!rounds ? (
            !error && "Завантаження…"
          ) : !rounds.length ? (
            <small>Ще немає раундів.</small>
          ) : (
            <ol>
              {rounds.map((r) => (
                <li className="round-item" key={r.id}>
                  <div>
                    <h3>{r.title}</h3>
                    <small>
                      {new Date(r.created_at).toLocaleString("uk-UA")} ·{" "}
                      {r.final_estimate
                        ? "Оцінка " + r.final_estimate
                        : r.status === "voting"
                          ? "Голосування"
                          : "Відкрито"}
                    </small>
                  </div>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(
                        { action: "delete_round", round_id: r.id },
                        `Видалити раунд «${r.title}», його голоси та підсумкову оцінку? Цю дію неможливо скасувати.`,
                      )
                    }
                  >
                    Видалити раунд
                  </button>
                </li>
              ))}
            </ol>
          )}
          <button
            className="danger"
            disabled={busy}
            onClick={() =>
              run(
                { action: "delete_room" },
                `Назавжди видалити кімнату «${room.name}» з усіма учасниками, голосами та історією?`,
              )
            }
          >
            Видалити кімнату
          </button>
        </div>
      )}
    </section>
  );
}

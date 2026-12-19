"use client";
import { use } from "react";
import { historyCsv } from "@scrumik/shared";
import { useHistory } from "../../../../lib/useRoom";

export default function History({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const code = use(params).code.toUpperCase();
  const { room, offline } = useHistory(code);
  if (!room)
    return <main>{offline ? "Відновлюємо зв’язок…" : "Завантаження…"}</main>;
  const { entries } = room;
  function download() {
    const url = URL.createObjectURL(
      new Blob([historyCsv(entries)], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "scrumik-" + code + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <main className="room">
      <a className="history-link" href={"/room/" + code}>
        ← {room.name}
      </a>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2>Історія оцінок</h2>
        {entries.length > 0 && (
          <button className="primary" onClick={download}>
            Завантажити CSV
          </button>
        )}
      </div>
      {offline && <span>Відновлюємо зв’язок…</span>}
      {entries.length === 0 ? (
        <section className="tabletop">
          <h3>Збережених оцінок ще немає</h3>Вони з’являться тут, коли ведучий
          збереже підсумкову оцінку.
        </section>
      ) : (
        <ol className="box !block">
          {entries.map((e) => (
            <li key={e.id} className="entry">
              <div>
                <small>
                  <time dateTime={e.finalized_at}>
                    {new Date(e.finalized_at).toLocaleString("uk-UA", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </time>
                </small>
                <h3>{e.title}</h3>
                {e.ticket_url && (
                  <a
                    className="history-link"
                    href={e.ticket_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Переглянути тікет ↗
                  </a>
                )}
              </div>
              <b>{e.final_estimate}</b>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}

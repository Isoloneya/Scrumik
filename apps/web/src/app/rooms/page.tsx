"use client";
import { useState, useEffect } from "react";
import { rpc, local, client } from "../../lib/api";
type Owned = { name: string; code: string };
export default function Rooms() {
  const [rooms, setRooms] = useState<Owned[]>(),
    [email, setEmail] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (client) {
          const { data } = await client.auth.getSession();
          if (!data.session) {
            setRooms([]);
            return;
          }
          setEmail(data.session.user.email ?? "");
        }
        const data = await rpc<Owned[]>("my_rooms", {});
        if (active) setRooms(data);
      } catch {
        setError("Не вдалося завантажити кімнати. Оновіть сторінку.");
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);
  return (
    <main className="room">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2>Мої кімнати</h2>
        <a className="history-link" href="/">
          + Створити кімнату
        </a>
      </div>
      {local ? (
        <small>Локальна сесія · кімнати доступні до перезапуску сервера.</small>
      ) : email ? (
        <div>
          {email} ·{" "}
          <button
            className="history-link"
            onClick={async () => {
              const result = await client?.auth.signOut({ scope: "local" });
              if (result?.error) setError("Не вдалося вийти.");
              else location.assign("/");
            }}
          >
            Вийти
          </button>
        </div>
      ) : (
        <a className="history-link" href="/login">
          Увійти за допомогою email →
        </a>
      )}
      {error ? (
        <span role="alert">{error}</span>
      ) : !rooms ? (
        "Завантаження…"
      ) : rooms.length === 0 ? (
        <section className="tabletop">
          Ви ще не створили жодної кімнати.
        </section>
      ) : (
        <ol className="box !block">
          {rooms.map((r) => (
            <li className="entry" key={r.code}>
              <a href={"/room/" + r.code}>
                <small>{r.code}</small>
                <h3>{r.name}</h3>
              </a>
              <a className="history-link" href={"/room/" + r.code + "/history"}>
                Історія →
              </a>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}

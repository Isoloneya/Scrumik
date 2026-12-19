"use client";
import { useEffect, useState } from "react";
import { create, join, decks } from "@scrumik/shared";
import { rpc } from "../lib/api";
export default function Home() {
  const [hosting, setHosting] = useState(true),
    [code, setCode] = useState(""),
    [deck, setDeck] = useState("fibonacci");
  const [errors, setErrors] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const c = new URLSearchParams(location.search).get("code");
    if (new URLSearchParams(location.search).has("missing"))
      setErrors({ form: "Кімната недоступна або її видалено." });
    if (c) {
      setCode(c);
      setHosting(false);
    }
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    const cards =
      deck === "custom"
        ? String(fields.cards)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : decks[deck as keyof typeof decks];
    const result = hosting
      ? create.safeParse({ ...fields, deck: cards })
      : join.safeParse(fields);
    if (!result.success) {
      setErrors(
        Object.fromEntries(
          result.error.issues.map((i) => [
            i.path[0],
            i.path[0] === "deck"
              ? "Введіть 2–24 різні карти до 12 символів"
              : i.message,
          ]),
        ),
      );
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      const d = result.data;
      const id =
        "name" in d
          ? d.name_mode === "masked"
            ? await rpc("create_masked_room", { name: d.name, deck: d.deck })
            : await rpc("create_room", {
                name: d.name,
                deck: d.deck,
                display_name: d.display_name,
              })
          : await rpc("join_room", d);
      if (id) {
        location.assign("/room/" + id);
        return;
      }
      setErrors({ code: "Кімнату з таким кодом не знайдено." });
    } catch (e) {
      setErrors({
        form: e instanceof Error ? e.message : "Перевірте з’єднання",
      });
    }
    setBusy(false);
  }
  return (
    <main className="home">
      <section>
        <div className="fan" aria-hidden>
          <b>3</b>
          <b>5</b>
          <b>8</b>
        </div>
        <h1>
          Кожен голос <br />
          має <em>вагу.</em>
        </h1>
        <p>
          Оцінюйте задачі командою. Оберіть карти та відкрийте їх одночасно.
        </p>
      </section>
      <form className="box" onSubmit={submit}>
        <div className="tabs">
          {["Створити", "Приєднатися"].map((s, i) => (
            <button
              key={s}
              type="button"
              disabled={busy}
              aria-pressed={hosting === (i === 0)}
              onClick={() => {
                setHosting(i === 0);
                setErrors({});
              }}
            >
              {s}
            </button>
          ))}
        </div>
        <label>
          Ваше ім’я
          <input
            name="display_name"
            placeholder="Олена"
            maxLength={30}
            autoComplete="given-name"
          />
          <span>{errors.display_name}</span>
        </label>
        {hosting ? (
          <>
            <label>
              Назва кімнати
              <input name="name" placeholder="Спринт 12" maxLength={80} />
              <span>{errors.name}</span>
            </label>
            <label>
              Імена учасників
              <select name="name_mode">
                <option value="names">Показувати імена</option>
                <option value="masked">Псевдоніми · Учасник 1, 2…</option>
              </select>
            </label>
            <label>
              Колода
              <select value={deck} onChange={(e) => setDeck(e.target.value)}>
                <option value="fibonacci">Фібоначчі</option>
                <option value="shirts">Розміри футболок</option>
                <option value="custom">Власна колода</option>
              </select>
            </label>
            {deck === "custom" ? (
              <label>
                Карти через кому
                <input name="cards" placeholder="1, 2, 4, 8, ?" />
                <span>{errors.deck}</span>
              </label>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {decks[deck as keyof typeof decks].map((c) => (
                  <small key={c} className="chip">
                    {c}
                  </small>
                ))}
              </div>
            )}
          </>
        ) : (
          <label>
            Код кімнати
            <input
              name="code"
              className="uppercase"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="A1B2C3"
              maxLength={6}
            />
            <span>{errors.code}</span>
          </label>
        )}
        <span role="alert">{errors.form}</span>
        <button className="primary w-full" disabled={busy}>
          {busy
            ? "Зачекайте…"
            : hosting
              ? "Створити кімнату →"
              : "Приєднатися →"}
        </button>
      </form>
    </main>
  );
}

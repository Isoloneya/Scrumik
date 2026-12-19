"use client";
import { useState } from "react";
import { client } from "../lib/api";
import { credentials } from "@scrumik/shared";
export default function AuthForm({ register = false }: { register?: boolean }) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const title = register ? "Створити акаунт" : "Увійти";
  return (
    <main className="room !max-w-md">
      <h2>{title}</h2>
      {client ? (
        <form
          className="box"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            const data = credentials.safeParse(
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            if (!data.success) {
              setMessage(data.error.issues[0].message);
              return;
            }
            if (!client) return;
            setBusy(true);
            try {
              const result = register
                ? await client.auth.signUp(data.data)
                : await client.auth.signInWithPassword(data.data);
              if (result.error)
                setMessage(
                  register
                    ? "Не вдалося створити акаунт. Перевірте email та пароль."
                    : "Перевірте email, пароль і підтвердження пошти.",
                );
              else if (result.data.session) location.assign("/rooms");
              else setMessage("Перевірте пошту та підтвердьте реєстрацію.");
            } catch {
              setMessage("Перевірте з’єднання.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Email
            <input name="email" type="email" autoComplete="email" />
          </label>
          <label>
            Пароль
            <input
              name="password"
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
            />
          </label>
          <small>
            Гостьові кімнати не переносяться. Увійдіть перед створенням кімнати,
            щоб мати доступ з інших пристроїв.
          </small>
          {message && <div role="status">{message}</div>}
          <button className="primary" disabled={busy}>
            {title}
          </button>
        </form>
      ) : (
        <p>
          Для входу за email потрібне підключення до Supabase. Ви можете
          створити локальну кімнату без реєстрації.
        </p>
      )}
      <a className="history-link" href={register ? "/login" : "/register"}>
        {register ? "Увійти" : "Створити акаунт"}
      </a>
      <a href="/">← На головну</a>
    </main>
  );
}

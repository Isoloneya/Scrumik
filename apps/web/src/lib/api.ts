import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const local = process.env.NODE_ENV === "development" && !url && !key;
export const client = url && key ? createClient(url, key) : null;
const messages: Record<string, string> = {
  HOST_UNAVAILABLE: "Учасник має відкрити кімнату в браузері.",
  NO_ROUND: "Раунд уже видалено.",
  ROUND_CLOSED: "Карти вже відкрито. Голосування завершено.",
  HOST_ONLY: "Ця дія доступна лише ведучому.",
  CANNOT_FINALIZE:
    "Оцінку можна зберегти лише раз після відкриття поточного раунду.",
  CANNOT_REVEAL: "Раунд уже відкрито або ви не ведучий.",
  RATE_LIMIT: "Забагато спроб. Зачекайте хвилину.",
  BAD_CARD: "Цієї карти немає в колоді.",
  BAD_DECK: "Перевірте колоду.",
  NOT_MEMBER: "Спочатку приєднайтеся до кімнати.",
};
export async function rpc<T = string>(
  method: string,
  args: Record<string, unknown>,
): Promise<T> {
  if (local) {
    const response = await fetch("/api/local", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method, args }),
    });
    const { data, error } = await response.json();
    if (error) throw Error(messages[error] ?? "Не вдалося виконати дію.");
    return data;
  }
  if (!client) throw Error("Додайте налаштування Supabase у .env.local");
  const session = await client.auth.getSession();
  if (!session.data.session) {
    const { error } = await client.auth.signInAnonymously();
    if (error) throw Error("Не вдалося увійти як гість.");
  }
  const { data, error } = await client.rpc(method, args);
  if (error) throw Error(messages[error.message] ?? "Не вдалося виконати дію.");
  return data;
}

import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";
import { createClient, processLock } from "@supabase/supabase-js";
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const db =
  url && key
    ? createClient(url, key, {
        auth: {
          storage: AsyncStorage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          lock: processLock,
        },
      })
    : null;
if (db)
  AppState.addEventListener("change", (state) => {
    if (state === "active") void db.auth.startAutoRefresh();
    else void db.auth.stopAutoRefresh();
  });
export async function enter(args: { code: string; display_name: string }) {
  if (!db) throw Error("Додайте налаштування Supabase.");
  const { data } = await db.auth.getSession();
  if (!data.session) {
    const { error } = await db.auth.signInAnonymously();
    if (error) throw Error("Не вдалося увійти як гість.");
  }
  const result = await db.rpc("join_room", args);
  if (result.error)
    throw Error(
      result.error.message === "RATE_LIMIT"
        ? "Забагато спроб. Зачекайте хвилину."
        : "Не вдалося увійти до кімнати.",
    );
  if (!result.data) throw Error("Кімнату з таким кодом не знайдено.");
}

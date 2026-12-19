import { useState } from "react";
import {
  Pressable,
  Text,
  TextInput,
  View,
  ScrollView,
  StyleSheet,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { code as roomCode, join, stats } from "@scrumik/shared";
import { db, enter } from "../lib/session";
import { useRoom } from "../lib/useRoom";

function Action({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={[s.button, disabled && { opacity: 0.55 }]}
      onPress={onPress}
    >
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
}
function Join({ onJoin }: { onJoin: (code: string) => void }) {
  const [code, setCode] = useState(""),
    [name, setName] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [permission, request] = useCameraPermissions();
  const [scanning, scan] = useState(false);
  async function submit() {
    const result = join.safeParse({ code, display_name: name });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      await enter(result.data);
      onJoin(result.data.code);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Перевірте з’єднання.");
    } finally {
      setBusy(false);
    }
  }
  if (scanning)
    return (
      <>
        <CameraView
          style={{ height: 350 }}
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={({ data }) => {
            const value = roomCode.safeParse(data);
            scan(false);
            if (value.success) {
              setCode(value.data);
              setError("");
            } else setError("Цей QR-код не містить коду кімнати.");
          }}
        />
        <Action label="Скасувати" onPress={() => scan(false)} />
      </>
    );
  return (
    <>
      <Text style={s.heading}>Приєднатися до кімнати</Text>
      <Text>Ваше ім’я</Text>
      <TextInput
        style={s.field}
        value={name}
        onChangeText={setName}
        maxLength={30}
        placeholder="Олена"
      />
      <Text>Код кімнати</Text>
      <TextInput
        style={s.field}
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={6}
        placeholder="A1B2C3"
      />
      {!db && (
        <Text>
          Для підключення заповніть apps/mobile/.env за прикладом .env.example.
        </Text>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      <Action label="Приєднатися →" disabled={busy || !db} onPress={submit} />
      <Action
        label="Сканувати QR"
        disabled={busy}
        onPress={async () => {
          if (permission?.granted || (await request()).granted) scan(true);
          else setError("Надайте доступ до камери або введіть код вручну.");
        }}
      />
    </>
  );
}
function Table({ code, exit }: { code: string; exit: () => void }) {
  const { room, refresh, offline } = useRoom(code);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const round = room?.round,
    open = round?.status === "revealed";
  const votes =
    room?.players.flatMap((p) => (p.value === null ? [] : [p.value])) ?? [];
  const { mean, median, consensus } = stats(votes);
  async function vote(value: string) {
    if (!round || !db) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await db.rpc("cast_vote", {
        round_id: round.id,
        value,
      });
      if (error)
        setError(
          error.message === "ROUND_CLOSED"
            ? "Карти вже відкрито."
            : "Голос не збережено. Спробуйте ще раз.",
        );
      await refresh();
    } catch {
      setError("Перевірте з’єднання.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Text style={s.heading}>
        {room?.name ??
          (room === null ? "Кімнату не знайдено" : "Завантаження…")}
      </Text>
      <Text>{code}</Text>
      {offline && <Text style={s.error}>Відновлюємо зв’язок…</Text>}
      {room && (
        <>
          <Text style={s.heading}>{round?.title ?? "Очікуємо на задачу"}</Text>
          {room.players.map((p) => (
            <Text style={s.field} key={p.seat}>
              {p.online ? "● Онлайн" : "○ Поза мережею"} · {p.host ? "★ " : ""}
              {p.name}
              {p.me ? " (ви)" : ""} ·{" "}
              {open ? (p.value ?? "—") : p.voted ? "✓ Голос є" : "Очікуємо"}
            </Text>
          ))}
          {round && !open && (
            <>
              <Text>
                {room.players.find((p) => p.me)?.voted
                  ? "Голос збережено. Вибір можна змінити."
                  : "Оберіть карту"}
              </Text>
              <View style={s.row}>
                {room.deck.map((value) => {
                  const selected = room.players.some(
                    (p) => p.me && p.value === value,
                  );
                  return (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      key={value}
                      disabled={busy || offline}
                      onPress={() => vote(value)}
                      style={[
                        s.card,
                        selected && { backgroundColor: "#b9f0d9" },
                      ]}
                    >
                      <Text style={s.heading}>{value}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}
          {open && mean !== null && (
            <Text>
              Середнє {+mean.toFixed(2)} · Медіана {median}
            </Text>
          )}
          {open && consensus && votes.length === room.players.length && (
            <Text>✓ Консенсус</Text>
          )}
          {!!round?.final_estimate && (
            <Text style={s.heading}>
              Підсумкова оцінка · {round.final_estimate}
            </Text>
          )}
        </>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      <Action label="До вибору кімнати" onPress={exit} />
    </>
  );
}
export default function App() {
  const [code, setCode] = useState("");
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#faf9f4" }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 16, padding: 22 }}
        >
          <Text style={s.logo}>✦ Scrumik</Text>
          {code ? (
            <Table code={code} exit={() => setCode("")} />
          ) : (
            <Join onJoin={setCode} />
          )}
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  logo: { fontSize: 32, fontWeight: "900", color: "#6742e6", marginBottom: 18 },
  heading: { fontSize: 23, fontWeight: "800", color: "#211c38" },
  field: {
    color: "#211c38",
    fontSize: 17,
    padding: 15,
    borderWidth: 1,
    borderColor: "#cecbd9",
    backgroundColor: "white",
    borderRadius: 12,
  },
  button: { backgroundColor: "#6742e6", padding: 16, borderRadius: 12 },
  buttonText: {
    color: "white",
    fontWeight: "700",
    textAlign: "center",
    fontSize: 17,
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  card: {
    minHeight: 82,
    minWidth: 60,
    maxWidth: "100%",
    padding: 10,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#211c38",
    backgroundColor: "white",
    justifyContent: "center",
    alignItems: "center",
  },
  error: { color: "#ae2243" },
});

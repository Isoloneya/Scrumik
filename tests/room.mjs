import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  channel: process.platform === "win32" ? "msedge" : undefined,
});
try {
  const url = process.env.TEST_URL || "http://127.0.0.1:3000";
  const host = await browser.newPage({
    viewport: { width: 1280, height: 850 },
  });
  const guest = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  for (const page of [host, guest]) {
    page.on("pageerror", (e) => console.error(e.message));
    page.on("response", async (r) => {
      if (r.status() >= 400)
        console.log(r.status(), (await r.text()).slice(0, 220));
    });
    await page.goto(url);
  }
  const click = (page, name) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 12000 });
  await host.locator("[name=display_name]").fill("Олена");
  await host.locator("[name=name]").fill("Команда Atlas");
  await click(host, "Створити кімнату →");
  const code = await host.locator(".code strong").innerText({ timeout: 20000 });
  await host.locator("summary").click();
  await host.locator("details svg").waitFor();
  await host.locator("summary").click();
  await click(guest, "Приєднатися");
  await guest.locator("[name=display_name]").fill("Андрій");
  await guest.locator("[name=code]").fill(code);
  await click(guest, "Приєднатися →");
  await guest.locator(".player").first().waitFor();
  await host.locator("[name=title]").fill("Фільтри в каталозі");
  await click(host, "Почати раунд");
  await click(guest, "8");
  await click(host, "5");
  await host.locator(".back").nth(1).waitFor();
  assert.equal(
    await host.locator(".player").nth(1).locator("b").innerText(),
    "✦",
  );
  assert.ok(
    await guest.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  if (!process.env.TEST_URL)
    await host.screenshot({ path: "docs/voting.png", fullPage: true });
  await click(host, "Відкрити карти");
  await guest.getByText(/Середнє 6.5/).waitFor();
  await host.getByText(/Середнє 6.5/).waitFor();
  if (!process.env.TEST_URL)
    await host.screenshot({ path: "docs/revealed.png", fullPage: true });
  await click(host, "Новий раунд");
  await guest.locator("button.card").first().waitFor();
  assert.equal(await guest.locator(".back").count(), 0);
  await click(guest, "8");
  await click(host, "8");
  await host.locator(".back").nth(1).waitFor();
  await click(host, "Відкрити карти");
  await host.getByText(/Консенсус/).waitFor();
  await click(host, "Зберегти оцінку");
  await guest.getByText("Підсумкова оцінка · 8").waitFor();
  await guest.getByText("Історія оцінок →").click();
  await guest.locator(".entry").waitFor();
  assert.equal(await guest.locator(".entry").count(), 1);
  assert.ok(
    await guest.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const file = guest.waitForEvent("download");
  await click(guest, "Завантажити CSV");
  const csv = await readFile(await (await file).path(), "utf8");
  assert.ok(csv.includes('"Фільтри в каталозі","","8"'));
  if (!process.env.TEST_URL)
    await guest.screenshot({ path: "docs/history.png", fullPage: true });
  await host.reload();
  await host.getByText("Підсумкова оцінка · 8").waitFor();
  assert.equal(await host.locator("[name=title]").inputValue(), "");
  await host.getByText("Мої кімнати").click();
  await host.getByText("Команда Atlas").waitFor();
  await guest.getByText("Мої кімнати").click();
  await guest.getByText(/Ви ще не створили/).waitFor();
  await host.goto(url);
  await host.locator("[name=display_name]").fill("Олена");
  await host.locator("[name=name]").fill("Передача");
  await host.locator("[name=name_mode]").selectOption("masked");
  await click(host, "Створити кімнату →");
  const masked = await host.locator(".code strong").innerText();
  await guest.goto(url + "/?code=" + masked);
  await guest.locator("[name=code]").waitFor();
  await guest.locator("[name=display_name]").fill("Петро");
  await click(guest, "Приєднатися →");
  await host.locator('.presence[data-online="true"]').nth(1).waitFor();
  assert.ok(!(await host.locator("main").innerText()).includes("Петро"));
  await guest.getByText(/Учасник 1/).waitFor();
  await host.locator("[name=title]").fill("Зміна ролей");
  await click(host, "Почати раунд");
  await click(guest, "3");
  await click(host, "Керування кімнатою +");
  await host.getByLabel("Новий ведучий").selectOption("2");
  host.once("dialog", (dialog) => dialog.accept());
  await click(host, "Передати й вийти");
  await host.waitForURL("**/rooms");
  await guest.getByRole("button", { name: "Відкрити карти" }).waitFor();
  await host.goto(url + "/room/" + masked);
  await host.locator(".player").first().waitFor();
  assert.equal(await host.getByText("Відкрити карти").count(), 0);
  await host.context().setOffline(true);
  await host.getByText("Відновлюємо зв’язок…").waitFor();
  assert.ok(
    await host.getByRole("button", { name: "3", exact: true }).isDisabled(),
  );
  await click(guest, "Відкрити карти");
  await guest.getByText(/Середнє 3/).waitFor();
  await host.context().setOffline(false);
  await host.getByText(/Середнє 3/).waitFor();
  await click(guest, "Керування кімнатою +");
  await guest.locator(".round-item").waitFor();
  assert.ok(
    await guest.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  guest.once("dialog", (dialog) => dialog.dismiss());
  await click(guest, "Видалити раунд");
  assert.equal(await guest.locator(".round-item").count(), 1);
  guest.once("dialog", (dialog) => dialog.accept());
  await click(guest, "Видалити раунд");
  await guest.getByText("Ще немає раундів.").waitFor();
  await host.getByText("Очікуємо на задачу").waitFor();
  guest.once("dialog", (dialog) => dialog.accept());
  await click(guest, "Видалити кімнату");
  await guest.waitForURL("**/rooms");
  await host.getByText("Кімната недоступна або її видалено.").waitFor();
  await host.goto(url + "/room/" + code);
  await click(host, "Керування кімнатою +");
  host.once("dialog", (dialog) => dialog.accept());
  await click(host, "Видалити кімнату");
  await host.waitForURL("**/rooms");
  console.log("PASS", url);
} finally {
  await browser.close();
}

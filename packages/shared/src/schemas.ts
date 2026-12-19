import { z } from "zod";
export const credentials = z.object({
  email: z.string().trim().email("Перевірте email"),
  password: z.string().min(6, "Пароль має містити щонайменше 6 символів"),
});
const name = z.string().trim().min(1, "Вкажіть ім’я").max(30, "До 30 символів");
export const code = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9]{6}$/, "Введіть 6 латинських літер або цифр")
  .toUpperCase();
export const join = z.object({ code, display_name: name });
export const create = z.object({
  name_mode: z.enum(["names", "masked"]).default("names"),
  name: z
    .string()
    .trim()
    .min(1, "Введіть назву кімнати")
    .max(80, "До 80 символів"),
  display_name: name,
  deck: z
    .array(z.string().trim().min(1).max(12))
    .min(2)
    .max(24)
    .refine((a) => new Set(a).size === a.length, "Приберіть повтори"),
});
export const task = z.object({
  title: z.string().trim().min(1, "Вкажіть задачу").max(200, "До 200 символів"),
  ticket_url: z
    .string()
    .trim()
    .refine(
      (v) => !v || (/^https?:\/\/[^\s]+$/i.test(v) && URL.canParse(v)),
      "Вкажіть адресу http або https",
    ),
});

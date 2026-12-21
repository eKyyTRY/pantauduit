import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { validateTelegramInitData } from "../src/lib/telegram-webapp";

function signInitData(fields: Record<string, string>, botToken: string): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) params.set(key, value);
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  params.set("hash", hash);
  return params.toString();
}

test("validasi initData Telegram menerima tanda tangan yang benar", () => {
  const token = "123456:token-uji";
  const now = 1_800_000_000;
  const initData = signInitData(
    {
      auth_date: String(now),
      query_id: "AAHdF6IQAAAAAN0XohDhrOrc",
      user: JSON.stringify({ id: 987654321, first_name: "Uji", username: "uji_tg" }),
    },
    token,
  );
  const result = validateTelegramInitData(initData, token, { now });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.user.id, 987654321);
    assert.equal(result.user.username, "uji_tg");
    assert.equal(result.authDate, now);
  }
});

test("validasi initData menolak data diubah, kedaluwarsa, atau tanpa hash", () => {
  const token = "123456:token-uji";
  const now = 1_800_000_000;
  const fields = {
    auth_date: String(now),
    user: JSON.stringify({ id: 987654321, first_name: "Uji" }),
  };
  const valid = signInitData(fields, token);
  const tampered = valid.replace("987654321", "111111111");
  assert.equal(validateTelegramInitData(tampered, token, { now }).ok, false);
  assert.equal(validateTelegramInitData(valid, "token-lain", { now }).ok, false);
  assert.equal(validateTelegramInitData(valid, token, { now: now + 4000 }).ok, false);
  assert.equal(validateTelegramInitData("auth_date=1&user=%7B%7D", token, { now }).ok, false);
  assert.equal(validateTelegramInitData("", token, { now }).ok, false);
});

#!/usr/bin/env node
import fs from 'node:fs';

const env = Object.fromEntries(
  fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => {
      const index = line.indexOf('=');
      return [line.slice(0, index), line.slice(index + 1)];
    }),
);

const token = env.TELEGRAM_BOT_TOKEN;
const secret = env.TELEGRAM_WEBHOOK_SECRET;
const target = 'https://chapter.srv.io.vn/api/telegram/webhook';
const allowedUpdates = ['message', 'my_chat_member'];

if (!token || !secret) throw new Error('Telegram webhook credentials are not configured.');
if (!/^https:\/\/chapter\.srv\.io\.vn\/api\/telegram\/webhook$/.test(target)) {
  throw new Error('Refusing an unapproved webhook origin.');
}

async function bot(method, body) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) throw new Error(`Telegram ${method} failed.`);
  return payload.result;
}

await bot('setWebhook', {
  url: target,
  secret_token: secret,
  allowed_updates: allowedUpdates,
  drop_pending_updates: false,
});

const info = await bot('getWebhookInfo', {});
if (info.url !== target) throw new Error('Telegram did not retain the requested webhook URL.');
if (JSON.stringify(info.allowed_updates || []) !== JSON.stringify(allowedUpdates)) {
  throw new Error('Telegram did not retain the requested allowed updates.');
}

console.log(JSON.stringify({
  url: info.url,
  pending_update_count: info.pending_update_count,
  last_error_date: info.last_error_date || null,
  last_error_message: info.last_error_message || null,
  allowed_updates: info.allowed_updates || [],
}, null, 2));

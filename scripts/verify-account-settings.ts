import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const account = readFileSync('src/pages/Account.tsx', 'utf8');
const shell = readFileSync('src/components/AppShell.tsx', 'utf8');
const telegramRepository = readFileSync('src/telegram/repository.ts', 'utf8');

assert.match(account, /<TelegramSettings\b/, 'Telegram settings must remain on Account');
assert.match(account, /<MembershipStatusCard\b/, 'membership status must remain on Account');
assert.match(account, /<BillingHistoryCard\b/, 'billing history must remain on Account');
assert.doesNotMatch(account, />Explore membership</, 'standalone membership CTA must not be duplicated on Account');
assert.doesNotMatch(shell, /nousa-comparison|Calm preview|Original ↗/, 'accepted Calm shell must not expose comparison UI');
assert.match(telegramRepository, /x\.name===table\|\|x\.name==='chapter\.'\+table/, 'Telegram readiness must accept PostgreSQL search_path-qualified regclass names');

console.log('PASS Account cleanup and Telegram readiness naming contract');

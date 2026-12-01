import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const account = readFileSync('src/pages/Account.tsx', 'utf8');
const shell = readFileSync('src/components/AppShell.tsx', 'utf8');

assert.match(account, /<TelegramSettings\b/, 'Telegram settings must remain on Account');
assert.match(account, /<MembershipStatusCard\b/, 'membership status must remain on Account');
assert.match(account, /<BillingHistoryCard\b/, 'billing history must remain on Account');
assert.doesNotMatch(account, />Explore membership</, 'standalone membership CTA must not be duplicated on Account');
assert.doesNotMatch(shell, /nousa-comparison|Calm preview|Original ↗/, 'accepted Calm shell must not expose comparison UI');

console.log('PASS Account keeps Telegram/membership/billing and removes duplicate membership + Calm comparison controls');

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const account = readFileSync('src/pages/Account.tsx', 'utf8');
const shell = readFileSync('src/components/AppShell.tsx', 'utf8');
const previewNavigation = readFileSync('src/components/PreviewNavigation.tsx', 'utf8');
const telegramRepository = readFileSync('src/telegram/repository.ts', 'utf8');

assert.match(account, /<TelegramSettings\b/, 'Telegram settings must remain on Account');
assert.doesNotMatch(account, /MembershipStatusCard|BillingHistoryCard|OnboardingHelp|Explore membership/, 'Account must contain only Telegram delivery settings');
assert.doesNotMatch(shell, /nousa-comparison|Calm preview|Original ↗/, 'accepted Calm shell must not expose comparison UI');
assert.match(shell, /params\.delete\('uiPreview'\)/, 'legacy Calm URLs must be canonicalized');
assert.match(previewNavigation, /mode === 'calm' \? null : mode/, 'normal navigation must not propagate the accepted Calm query flag');
assert.match(telegramRepository, /x\.name===table\|\|x\.name==='chapter\.'\+table/, 'Telegram readiness must accept PostgreSQL search_path-qualified regclass names');

console.log('PASS Telegram-only Account, canonical Calm URL, and Telegram readiness contracts');

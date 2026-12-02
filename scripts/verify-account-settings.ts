import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const account = readFileSync('src/pages/Account.tsx', 'utf8');
const settings = readFileSync('src/components/telegram/TelegramSettings.tsx', 'utf8');
const identity = readFileSync('src/components/telegram/IdentityCard.tsx', 'utf8');
const shell = readFileSync('src/components/AppShell.tsx', 'utf8');
const previewNavigation = readFileSync('src/components/PreviewNavigation.tsx', 'utf8');
const telegramRepository = readFileSync('src/telegram/repository.ts', 'utf8');

assert.match(account, /<TelegramSettings\b/, 'Telegram settings must remain on Account');
assert.match(account, /text-xs font-bold uppercase tracking-\[0\.18em\] text-natural-sage/, 'Settings eyebrow must match the shared page eyebrow typography');
assert.doesNotMatch(account, /font-mono/, 'Settings eyebrow must not use the code font');
assert.doesNotMatch(account, /MembershipStatusCard|BillingHistoryCard|OnboardingHelp|Explore membership/, 'Account must contain only Telegram delivery settings');
assert.match(settings, /Telegram delivery/, 'Settings must name the delivery section');
assert.doesNotMatch(settings, /Telegram delivery V2/, 'Internal V2 label must not be user-facing');
assert.match(settings, /Set up delivery/, 'Settings must include setup guidance');
assert.match(identity, /Connect Telegram/, 'Identity action must be state-specific');
assert.match(identity, /Open Telegram/, 'Pending links must explain the next action');
assert.match(identity, /Copy connection link/, 'Pending links must expose a named copy action');
assert.match(identity, /Generate new link/, 'Expired links must expose a named recovery action');
assert.doesNotMatch(identity, /Connect \/ Retry/, 'Ambiguous connection label must be removed');
assert.doesNotMatch(shell, /nousa-comparison|Calm preview|Original ↗/, 'accepted Calm shell must not expose comparison UI');
assert.match(shell, /params\.delete\('uiPreview'\)/, 'legacy Calm URLs must be canonicalized');
assert.match(previewNavigation, /mode === 'calm' \? null : mode/, 'normal navigation must not propagate the accepted Calm query flag');
assert.match(telegramRepository, /x\.name===table\|\|x\.name==='chapter\.'\+table/, 'Telegram readiness must accept PostgreSQL search_path-qualified regclass names');

console.log('PASS Telegram settings hierarchy, setup guidance, explicit connection states, Calm URL, and readiness contracts');
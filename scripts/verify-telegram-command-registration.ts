import assert from 'node:assert/strict';
import { canonicalBotCommands, commandHelpText, parseTelegramCommand } from '../src/telegram/bot-commands.js';
import { reconcileBotCommands } from '../src/telegram/bot-command-registration.js';
import { fixture, OWNER } from './fixtures/telegram-v2.js';
import { handleUpdate } from '../src/telegram/webhook.js';

assert.deepEqual(canonicalBotCommands(), [
 { command: 'help', description: 'Help and Chapter settings' },
 { command: 'status', description: 'Connection and delivery status' },
 { command: 'book', description: 'List or send an allowed book' },
]);
assert.match(commandHelpText(), /\/book <code>/);
assert.deepEqual(parseTelegramCommand(' /HELP@FixtureBot ', 'FixtureBot'), { name: 'help', legacy: false });
assert.deepEqual(parseTelegramCommand('/book ABCDEF123456', 'FixtureBot'), { name: 'book', code: 'abcdef123456', destination: undefined, legacy: false });
assert.deepEqual(parseTelegramCommand('/chapter_send abcdef123456', 'FixtureBot'), { name: 'book', code: 'abcdef123456', destination: undefined, legacy: true });
assert.deepEqual(parseTelegramCommand('/chapter_books', 'FixtureBot'), { name: 'book', code: undefined, destination: undefined, legacy: true });
assert.equal(parseTelegramCommand('/book@Other', 'FixtureBot'), null);
assert.equal(parseTelegramCommand('/book a book title', 'FixtureBot'), null);

const calls: Array<{ method: string; payload: unknown }> = [];
const bot = { call: async (method: string, payload: unknown) => {
 calls.push({ method, payload });
 return method === 'getMyCommands' ? [] : true;
} };
assert.equal(await reconcileBotCommands(bot as any, false), 'disabled');
assert.equal(calls.length, 0, 'owner gate OFF must not contact Bot API');
assert.equal(await reconcileBotCommands(bot as any, true), 'updated');
assert.deepEqual(calls.map(call => call.method), ['getMyCommands', 'setMyCommands']);
assert.deepEqual((calls[1].payload as any).commands, canonicalBotCommands());
const matchingBot = { call: async (method: string) => method === 'getMyCommands' ? canonicalBotCommands() : assert.fail('setMyCommands not expected') };
assert.equal(await reconcileBotCommands(matchingBot as any, true), 'unchanged');

const f = await fixture();
try {
 const { d } = await f.seed();
 await handleUpdate(f.outbox, { update_id: 101, message: { chat: { id: 123, type: 'private' }, from: { id: 123 }, text: '/help@FixtureBot' } }, 'FixtureBot');
 assert.match(f.sends.at(-1)?.text || '', /\/status/);
 assert.equal(f.sends.at(-1)?.reply_markup.inline_keyboard[0][0].text, 'Open Chapter settings');
 await new Promise(resolve => setTimeout(resolve, 1050));

 await handleUpdate(f.outbox, { update_id: 102, message: { chat: { id: 123, type: 'private' }, from: { id: 123 }, text: '/chapter_books' } }, 'FixtureBot');
 assert.match(f.sends.at(-1)?.text || '', /Use \/help, \/status, or \/book next time/);
 await new Promise(resolve => setTimeout(resolve, 1050));
 await handleUpdate(f.outbox, { update_id: 103, message: { chat: { id: 123, type: 'private' }, from: { id: 123 }, text: '/book 000000000000' } }, 'FixtureBot');
 assert.match(f.sends.at(-1)?.text || '', /Book code is not authorized/);
 await new Promise(resolve => setTimeout(resolve, 1050));
 await handleUpdate(f.outbox, { update_id: 104, message: { chat: { id: 123, type: 'private' }, from: { id: 123 }, text: '/status' } }, 'FixtureBot');
 assert.match(f.sends.at(-1)?.text || '', /Destination: active/);

 await handleUpdate(f.outbox, { update_id: 105, message: { chat: { id: -777, type: 'channel' }, from: { id: 123 }, text: '/help' } }, 'FixtureBot');
 assert.equal(f.sends.length, 4, 'channel posts never authenticate a manager');

 await f.pool.query("INSERT INTO chapter.telegram_destinations(environment,manager_user_id,identity_id,chat_id,type,label,state,activated_at) SELECT environment,manager_user_id,identity_id,'-777','supergroup','Unrelated','active',now()-interval '1 day' FROM chapter.telegram_destinations WHERE id=$1", [d.id]);
 const otherDestination = (await f.pool.query("SELECT id FROM chapter.telegram_destinations WHERE chat_id='-777'")).rows[0].id;
 await f.pool.query("INSERT INTO chapter.telegram_subscriptions(environment,destination_id,local_time,timezone,enabled,next_run_at) VALUES('dev',$1,'00:00','Asia/Bangkok',true,now())", [otherDestination]);
 await f.pool.query("INSERT INTO chapter.telegram_book_grants(environment,destination_id,book_id,granted_by) VALUES('dev',$1,(SELECT book_id FROM chapter.telegram_book_grants WHERE destination_id=$2),$3)", [otherDestination, d.id, OWNER]);
 await f.outbox.enqueue(OWNER, d.id);
 await f.outbox.enqueue(OWNER, otherDestination);
 await handleUpdate(f.outbox, { update_id: 106, my_chat_member: { chat: { id: 123, type: 'private' }, new_chat_member: { status: 'kicked' } } }, 'FixtureBot');
 const affected = await f.pool.query("SELECT d.chat_id,d.state,s.enabled FROM chapter.telegram_destinations d JOIN chapter.telegram_subscriptions s ON s.environment=d.environment AND s.destination_id=d.id WHERE d.environment='dev' ORDER BY d.chat_id");
 assert.deepEqual(affected.rows.map(row => [row.chat_id, row.state, row.enabled]), [['-777', 'active', true], ['123', 'error', false]]);
 assert.equal((await f.pool.query("SELECT state FROM chapter.telegram_deliveries WHERE destination_id=$1", [d.id])).rows[0].state, 'canceled');
 assert.equal((await f.pool.query("SELECT state FROM chapter.telegram_deliveries WHERE destination_id=(SELECT id FROM chapter.telegram_destinations WHERE chat_id='-777')")).rows[0].state, 'pending');
 console.log('PASS canonical menu reconciliation, aliases, authorization, and isolated my_chat_member revocation');
} finally { await f.close(); }

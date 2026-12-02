import type { Outbox } from './outbox.js';
import { numericSender, verifyRights } from './destinations.js';
import { commandHelpText, parseTelegramCommand } from './bot-commands.js';

const legacyNotice = ' Use /help, /status, or /book next time.';

type CommandReply = { text: string; reply_markup?: { inline_keyboard: Array<Array<{ text: string; url: string }>> } };

export function parseCommand(text: unknown, username: string) {
  return parseTelegramCommand(text, username);
}

function withLegacyNotice(text: string, legacy: boolean): string {
  return legacy ? text + legacyNotice : text;
}

export async function command(outbox: Outbox, message: any, username: string, c: any): Promise<CommandReply | null> {
  const cmd = parseCommand(message?.text, username);
  const sender = numericSender(message);
  if (!cmd || !sender || message.chat?.type === 'channel') return null;

  const { repo, bot } = outbox;
  const identity = (await c.query(
    'SELECT * FROM chapter.telegram_identities WHERE environment=$1 AND telegram_user_id=$2 AND revoked_at IS NULL',
    [repo.environment, sender],
  )).rows[0];
  if (!identity) return { text: withLegacyNotice('Reconnect through Chapter first.', cmd.legacy) };

  const privateChat = message.chat?.type === 'private' && String(message.chat.id) === identity.private_chat_id;
  const destination = privateChat && cmd.destination
    ? await repo.destination(identity.user_id, cmd.destination, c)
    : (await c.query(
      "SELECT * FROM chapter.telegram_destinations WHERE environment=$1 AND manager_user_id=$2 AND chat_id=$3 AND thread_id=$4 AND state<>'revoked'",
      [repo.environment, identity.user_id, String(message.chat.id), Number(message.message_thread_id) || 0],
    )).rows[0];
  if (!destination) return { text: withLegacyNotice('Destination is not configured in this topic.', cmd.legacy) };

  await verifyRights(bot, identity, destination.chat_id, destination.type);
  if (cmd.name === 'help') {
    const origin = outbox.origin.replace(/\/$/, '');
    return {
      text: withLegacyNotice(commandHelpText(), cmd.legacy),
      reply_markup: origin.startsWith('https://') ? {
        inline_keyboard: [[{ text: 'Open Chapter settings', url: `${origin}/account` }]],
      } : undefined,
    };
  }
  if (cmd.name === 'status') {
    const history = await repo.history(identity.user_id, destination.id);
    return { text: withLegacyNotice(`Destination: ${destination.state}. Recent deliveries: ${history.length}. ${history[0]?.state || 'No delivery'}.`, cmd.legacy) };
  }

  const books = (await c.query(
    "SELECT g.code,b.title,b.id FROM chapter.telegram_book_grants g JOIN chapter.books b ON b.id=g.book_id AND b.owner_id=$3 WHERE g.environment=$1 AND g.destination_id=$2 AND g.granted_by=$3 AND g.revoked_at IS NULL AND b.status='active' ORDER BY g.code",
    [repo.environment, destination.id, identity.user_id],
  )).rows;
  if (!cmd.code) {
    return { text: withLegacyNotice(books.length ? books.map((book: any) => `${book.code} · ${book.title}`).join('\n').slice(0, 3000) : 'No explicitly granted books.', cmd.legacy) };
  }
  const book = books.find((entry: any) => entry.code === cmd.code);
  if (!book) return { text: withLegacyNotice('Book code is not authorized for this destination.', cmd.legacy) };
  const result = await outbox.enqueue(identity.user_id, destination.id, undefined, book.id, c);
  return { text: withLegacyNotice(`${result.date}: ${result.queued} queued. ${result.queued ? 'Delivery is asynchronous.' : 'Already queued/sent or no new summary.'}`, cmd.legacy) };
}

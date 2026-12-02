export type CanonicalCommandName = 'help' | 'status' | 'book';

export type BotCommandDefinition = Readonly<{
  command: CanonicalCommandName;
  description: string;
  usage: string;
}>;

// This is the sole public command definition. The Telegram menu, parser help,
// and Account guide import it; legacy /chapter_* names intentionally do not.
export const TELEGRAM_BOT_COMMANDS: readonly BotCommandDefinition[] = Object.freeze([
  { command: 'help', description: 'Help and Chapter settings', usage: '/help' },
  { command: 'status', description: 'Connection and delivery status', usage: '/status' },
  { command: 'book', description: 'List or send an allowed book', usage: '/book <code>' },
]);

export const TELEGRAM_SETTINGS_BUTTON_TEXT = 'Open Chapter settings';

const byName = new Map(TELEGRAM_BOT_COMMANDS.map((entry) => [entry.command, entry]));
const legacyNames: Readonly<Record<string, CanonicalCommandName>> = Object.freeze({
  chapter_help: 'help',
  chapter_status: 'status',
  chapter_books: 'book',
  chapter_send: 'book',
});

export type ParsedTelegramCommand = Readonly<{
  name: CanonicalCommandName;
  code?: string;
  destination?: string;
  legacy: boolean;
}>;

export function commandHelpText(): string {
  return [
    'Chapter commands:',
    ...TELEGRAM_BOT_COMMANDS.map((entry) => `${entry.usage} — ${entry.description}`),
    'Example: /book abcdef123456',
  ].join('\n');
}

export function parseTelegramCommand(text: unknown, username: string): ParsedTelegramCommand | null {
  if (typeof text !== 'string') return null;
  const match = text.trim().match(/^\/([A-Za-z_]+)(?:@([A-Za-z0-9_]+))?(?:\s+(.+?))?$/);
  if (!match || (match[2] && match[2].toLowerCase() !== username.replace(/^@/, '').toLowerCase())) return null;

  const rawName = match[1].toLowerCase();
  const legacy = Object.prototype.hasOwnProperty.call(legacyNames, rawName);
  const name = legacy ? legacyNames[rawName] : byName.has(rawName as CanonicalCommandName) ? rawName as CanonicalCommandName : null;
  if (!name) return null;

  const args = (match[3] || '').trim().split(/\s+/).filter(Boolean);
  if (name === 'help' || name === 'status') return args.length === 0 ? { name, legacy } : null;
  if (args.length > 2 || args[0] && !/^[a-f0-9]{12}$/i.test(args[0])) return null;
  if (args[1] && !/^[a-f0-9-]{36}$/i.test(args[1])) return null;

  // /chapter_books never accepted arguments; /chapter_send was the old send form.
  if (rawName === 'chapter_books' && args.length !== 0) return null;
  if (rawName === 'chapter_send' && args.length === 0) return null;
  return { name, code: args[0]?.toLowerCase(), destination: args[1]?.toLowerCase(), legacy };
}

export function canonicalBotCommands() {
  return TELEGRAM_BOT_COMMANDS.map(({ command, description }) => ({ command, description }));
}

export function isCanonicalBotCommandList(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  const expected = canonicalBotCommands();
  return value.length === expected.length && value.every((entry, index) =>
    !!entry && typeof entry === 'object' &&
    (entry as { command?: unknown }).command === expected[index].command &&
    (entry as { description?: unknown }).description === expected[index].description,
  );
}

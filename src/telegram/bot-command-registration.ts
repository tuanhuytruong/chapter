import type { BotClient } from './client.js';
import { canonicalBotCommands, isCanonicalBotCommandList } from './bot-commands.js';

/**
 * Reconcile shared bot menu metadata only when the explicit PRD owner gate is on.
 * This deliberately uses get/setMyCommands and never touches webhook methods.
 */
export async function reconcileBotCommands(bot: Pick<BotClient, 'call'> | null, commandsOwner: boolean): Promise<'disabled' | 'unchanged' | 'updated'> {
  if (!commandsOwner || !bot) return 'disabled';
  const current = await bot.call('getMyCommands', {});
  if (isCanonicalBotCommandList(current)) return 'unchanged';
  await bot.call('setMyCommands', { commands: canonicalBotCommands() });
  return 'updated';
}

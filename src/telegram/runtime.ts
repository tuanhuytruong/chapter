import { config } from '../config.js';
import { getPool } from '../db.js';
import { TelegramRepository } from './repository.js';
import { BotClient } from './client.js';
import { Outbox } from './outbox.js';
import { startTelegramRuntime } from './runtime-loop.js';
import { reconcileBotCommands } from './bot-command-registration.js';
let instance: Outbox|null=null;
export function telegramService() {
 if(!config.telegramEnvironment||config.telegramEnvironment!==config.appEnv||!config.telegramBotToken)return null;
 if(!instance){const repo=new TelegramRepository(getPool(),config.telegramEnvironment);instance=new Outbox(repo,new BotClient(config.telegramBotToken,repo),config.telegramChapterOrigin,config.telegramSenderEnabled);}
 return instance;
}
export async function startTelegram() {
 const service=telegramService();
 // Commands are shared bot metadata, deliberately independent of delivery flags
 // and the webhook route. The default gate is OFF and DEV is hard-disabled in config.
 await reconcileBotCommands(service?.bot||null,config.telegramCommandsOwner).catch(()=>undefined);
 return startTelegramRuntime(service,config.telegramSchedulerEnabled);
}
export { startTelegramRuntime } from './runtime-loop.js';

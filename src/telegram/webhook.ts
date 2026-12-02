import type { Outbox } from './outbox.js';
import type { TelegramRepository } from './repository.js';
import { consumeIdentity } from './identity.js';
import { activateDestination, numericSender, verifyRights } from './destinations.js';
import { command, parseCommand } from './commands.js';
import { migrateChat } from './migration.js';
import { hash } from './repository.js';
import { consumeRateLimit } from './limits.js';

export async function identityLinkEnvironment(pool: Pick<TelegramRepository['pool'],'query'>,token: string) {
 const pending=await pool.query("SELECT environment FROM chapter.telegram_link_requests WHERE token_hash=$1 AND purpose='identity' AND consumed_at IS NULL AND expires_at>now()",[hash(token)]);
 return pending.rowCount===1&&['dev','prd'].includes(pending.rows[0].environment)?pending.rows[0].environment as 'dev'|'prd':null;
}

function membershipLost(update: any) {
 const member=update?.my_chat_member?.new_chat_member;
 if (!member) return false;
 if (['left','kicked','restricted'].includes(member.status)) return true;
 return update.my_chat_member?.chat?.type === 'channel' && member.status === 'administrator' && !member.can_post_messages;
}

export async function handleUpdate(outbox: Outbox,update: any,username: string) {
 if(!Number.isSafeInteger(update?.update_id))return;
 const {repo,bot}=outbox;
 let reply: {chat: unknown; thread?: unknown; text: string; reply_markup?: any} | null = null;
 try { reply=await repo.transaction(async c=>{
  const inserted=await c.query('INSERT INTO chapter.telegram_webhook_updates(environment,bot_key,update_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING update_id',[repo.environment,bot.key,update.update_id]);
  if(!inserted.rowCount)return null;

  // Telegram sends this only for the bot's own membership. Permission loss fails
  // closed for this chat/topic's destination without touching any other authority.
  const membership=update.my_chat_member;
  if(membership){
   if(membershipLost(update) && membership.chat?.id !== undefined){
    const affected=(await c.query("UPDATE chapter.telegram_destinations SET state='error',permissions_checked_at=now() WHERE environment=$1 AND chat_id=$2 AND state<>'revoked' RETURNING id,manager_user_id",[repo.environment,String(membership.chat.id)])).rows;
    for(const destination of affected){
     await c.query('UPDATE chapter.telegram_subscriptions SET enabled=false WHERE environment=$1 AND destination_id=$2',[repo.environment,destination.id]);
     await repo.cancel(c,destination.manager_user_id,destination.id);
    }
   }
   return null;
  }

  const m=update.message;if(!m)return null;
  if(m.migrate_to_chat_id){await migrateChat(repo,c,String(m.chat.id),String(m.migrate_to_chat_id));return null;}
  if(parseCommand(m.text,username)&&!await consumeRateLimit(repo,c,hash(String(m.from?.id||m.chat?.id)),1000))return null;
  const start=typeof m.text==='string'&&m.text.match(/^\/start chapter_([A-Za-z0-9_-]{24,})$/);
  if(start){
   try { await consumeIdentity(repo,c,start[1],m); return {chat:m.chat.id,text:'Linked. Configure books and consent in Chapter. Sending remains disabled until enabled.'}; }
   catch { return {chat:m.chat?.id,text:'This Chapter link is expired or already used. Open Chapter Account and create a new Connect Telegram link.'}; }
  }
  const bind=typeof m.text==='string'&&m.text.match(/^\/chapter_bind(?:@([A-Za-z0-9_]+))?\s+([A-Za-z0-9_-]{24,})$/);
  if(bind){
   if(bind[1]&&bind[1].toLowerCase()!==username.replace(/^@/,'').toLowerCase())return null;
   const sender=numericSender(m);if(!sender||!['group','supergroup'].includes(m.chat?.type))throw new Error('GROUP_SENDER_REQUIRED');
   const request=await repo.consume(c,bind[2],'destination');if(!request)throw new Error('TOKEN_EXPIRED_OR_USED');
   const identity=await repo.identity(request.user_id,c);if(!identity||identity.telegram_user_id!==sender)throw new Error('IDENTITY_MISMATCH');
   const chat=await verifyRights(bot,identity,String(m.chat.id));await activateDestination(repo,c,identity,chat,Number(m.message_thread_id)||0);
   return {chat:m.chat.id,thread:m.message_thread_id,text:'Destination verified. No books shared yet. Configure explicit consent in Chapter.'};
  }
  const result=await command(outbox,m,username,c);return result?{chat:m.chat.id,thread:m.message_thread_id,...result}:null;
 }); } catch { return; }
 // Invalid/expired input must be acknowledged without poisoning Telegram's webhook queue.
 if(reply)await bot.call('sendMessage',{chat_id:reply.chat,message_thread_id:reply.thread,text:reply.text,reply_markup:reply.reply_markup},{outbound:true,group:String(reply.chat).startsWith('-')}).catch(()=>undefined);
}

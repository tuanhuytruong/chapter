import React from 'react';
import { TELEGRAM_BOT_COMMANDS } from '../../telegram/bot-commands.js';

export default function BotCommandGuide() {
 return <section className="telegram-guide space-y-2" aria-labelledby="telegram-bot-commands-title">
  <h3 id="telegram-bot-commands-title" className="text-base font-bold">Bot commands</h3>
  <p className="text-natural-muted">Use these commands in an authorized private chat, group, or topic. Only books explicitly granted to that destination are listed or queued.</p>
  <ul>
   {TELEGRAM_BOT_COMMANDS.map(command => <li key={command.command}><code className="telegram-code">{command.usage}</code> — {command.description}</li>)}
  </ul>
 </section>;
}

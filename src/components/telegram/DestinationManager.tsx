import React, { useState } from 'react';
import { telegramRequest } from './IdentityCard';

export default function DestinationManager({ onChange }: { onChange: () => Promise<unknown> | void }) {
  const [command, setCommand] = useState('');
  const [channel, setChannel] = useState('');
  const [candidate, setCandidate] = useState<any>(null);
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'group' | 'channel' | 'confirm' | null>(null);
  const act = async (kind: NonNullable<typeof busy>, operation: () => Promise<void>) => {
    setBusy(kind); setError(''); setNotice('');
    try { await operation(); } catch (requestError: any) { setError(requestError.message || 'Telegram action unavailable.'); } finally { setBusy(null); }
  };
  const copyCommand = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(command);
      setNotice('Group or topic command copied. Paste it in the intended Telegram group or topic.');
    } catch { setError('Couldn’t copy the group or topic command. Select it and copy it manually.'); }
  };
  return <section className="telegram-destination-manager" aria-labelledby="telegram-add-destination-title">
    <div><h2 id="telegram-add-destination-title" className="text-lg font-bold">Add a destination</h2><p className="text-natural-muted">Add each destination separately. Connecting an account never shares books.</p></div>
    <div className="telegram-destination-path"><h3 className="font-bold">Group or topic</h3><p className="text-natural-muted">Create a one-time command, then paste it in the intended Telegram group or forum topic.</p><button className="telegram-secondary" disabled={busy !== null} onClick={() => void act('group', async () => { const link = await telegramRequest('/destination-link', 'POST'); setCommand(link.command); setNotice('Group or topic command ready. It expires soon.'); })}>{busy === 'group' ? 'Preparing…' : 'Create group or topic command'}</button>{command && <div className="space-y-2"><code className="telegram-code">{command}</code><button className="telegram-secondary" onClick={copyCommand}>Copy group or topic command</button></div>}</div>
    <div className="telegram-destination-path"><h3 className="font-bold">Channel</h3><p className="text-natural-muted">Check that you manage the channel and the bot can post before confirming it.</p><label>Channel @username or ID<input aria-label="Channel @username or ID" value={channel} onChange={event => setChannel(event.target.value)} placeholder="@your_channel" /></label><button className="telegram-secondary" disabled={busy !== null || !channel.trim()} onClick={() => void act('channel', async () => { const next = await telegramRequest('/channels/verify', 'POST', { channel }); setCandidate(next); setConsent(false); setNotice('Channel permissions checked. Review and explicitly confirm below.'); })}>{busy === 'channel' ? 'Checking permissions…' : 'Check channel permissions'}</button>{candidate && <div className="telegram-confirm"><p><strong>Review channel:</strong> {candidate.label}. It is not active yet.</p><label className="telegram-check"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /><span>I consent to configure sharing to this verified channel. I will choose books separately.</span></label><div className="telegram-actions"><button className="telegram-primary" disabled={busy !== null || !consent} onClick={() => void act('confirm', async () => { await telegramRequest('/channels/confirm', 'POST', { candidate: candidate.candidate, consent }); setCandidate(null); setChannel(''); setNotice('Channel added. Configure books and a schedule when ready.'); await onChange(); })}>{busy === 'confirm' ? 'Confirming…' : 'Confirm channel'}</button><button className="telegram-secondary" onClick={() => setCandidate(null)}>Cancel</button></div></div>}</div>
    {notice && <p className="telegram-notice" role="status">{notice}</p>}{error && <p role="alert">{error}</p>}
  </section>;
}

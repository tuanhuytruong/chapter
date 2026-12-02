import React, { useEffect, useRef, useState } from 'react';
import type { TelegramIdentity } from './types';
import { formatWhen } from './types';

export async function telegramRequest(path: string, method = 'GET', body?: unknown) {
  const response = await fetch('/api/telegram' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Unavailable');
  return data;
}

type Link = { url: string; until: number };
const expiryLabel = (seconds: number) => {
  const minutes = Math.floor(seconds / 60), rest = seconds % 60;
  return minutes ? `${minutes} min ${rest} sec` : `${rest} sec`;
};

export default function IdentityCard({ connected, identity, onChange }: {
  connected: boolean;
  identity?: TelegramIdentity | null;
  onChange: () => Promise<unknown> | void;
}) {
  const [link, setLink] = useState<Link | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<'link' | 'check' | 'disconnect' | null>(null);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [reconnectOpen, setReconnectOpen] = useState(false);
  const [disconnectImpact, setDisconnectImpact] = useState('Disconnecting revokes this Telegram identity and pauses affected destinations. Existing Telegram messages cannot be recalled.');
  const heading = useRef<HTMLHeadingElement>(null);
  const generation = useRef(0);
  const statusRequestActive = useRef(false);

  const refresh = async (check = false) => {
    if (statusRequestActive.current) return false;
    statusRequestActive.current = true;
    const requestGeneration = ++generation.current;
    try {
      const status = await telegramRequest(check ? '/status/check' : '/status', check ? 'POST' : 'GET');
      if (requestGeneration !== generation.current) return false;
      await onChange();
      if (status.connected) {
        setLink(null);
        setError('');
        setNotice('Telegram connected. You can now configure a destination.');
        window.setTimeout(() => heading.current?.focus(), 0);
        return true;
      }
      return false;
    } catch (requestError: any) {
      if (requestGeneration !== generation.current) return false;
      setError('Could not check Telegram right now. Your connection link is still valid; try again.');
      return false;
    } finally {
      statusRequestActive.current = false;
    }
  };

  useEffect(() => {
    if (!link) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const seconds = Math.max(0, Math.ceil((link.until - Date.now()) / 1000));
      if (!alive) return;
      setRemaining(seconds);
      if (!seconds) {
        setError('This connection link expired. Generate a new link to continue.');
        return;
      }
      if (document.visibilityState === 'visible') await refresh();
      if (alive && document.visibilityState === 'visible') timer = setTimeout(tick, 2500);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void tick(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    void tick();
    return () => {
      alive = false;
      generation.current++;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [link?.until]);

  useEffect(() => {
    if (connected) {
      setLink(null);
      setDisconnectOpen(false);
      setReconnectOpen(false);
    }
  }, [connected]);

  const connect = async () => {
    setBusy('link'); setError(''); setNotice('');
    try {
      const response = await telegramRequest('/link', 'POST');
      setLink({ url: response.url, until: Date.now() + response.expires_in_seconds * 1000 });
      setNotice('Connection link ready. Open Telegram and press Start to verify this account.');
    } catch (requestError: any) {
      setError(requestError.message || 'Could not create a connection link.');
    } finally { setBusy(null); }
  };

  const check = async () => {
    setBusy('check'); setError('');
    const nowConnected = await refresh(true);
    if (!nowConnected && !error) setNotice('Telegram is not connected yet. Press Start in Telegram, then check again.');
    setBusy(null);
  };

  const disconnect = async () => {
    setBusy('disconnect'); setError('');
    try {
      const response = await telegramRequest('/identity', 'DELETE', { confirm: 'disconnect' });
      const impact = response.impact || response;
      const destinations = impact.destinationsRevoked ?? impact.destinations_revoked;
      const schedules = impact.schedulesDisabled ?? impact.schedules_disabled;
      if (typeof destinations === 'number' || typeof schedules === 'number') {
        setNotice(`Telegram disconnected. ${destinations || 0} destination(s) revoked and ${schedules || 0} schedule(s) disabled.`);
      } else setNotice('Telegram disconnected. Affected destinations and schedules are no longer active.');
      setLink(null); setDisconnectOpen(false);
      await onChange();
    } catch (requestError: any) { setError(requestError.message || 'Could not disconnect Telegram.'); }
    finally { setBusy(null); }
  };

  const copyLink = async () => {
    if (!link) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(link.url);
      setNotice('Connection link copied. Open Telegram and press Start to verify.');
    } catch { setError('Couldn’t copy the connection link. Open Telegram instead.'); }
  };

  const hasAttention = identity?.health === 'attention';
  const linkedAt = identity?.linkedAt || identity?.linked_at;
  return <section className="telegram-card space-y-4" aria-labelledby="telegram-identity-title">
    <div className="space-y-1">
      <h2 id="telegram-identity-title" ref={heading} tabIndex={-1} className="text-lg font-bold">{connected ? 'Connected Telegram account' : 'Connect Telegram'}</h2>
      <p className="text-natural-muted">{connected ? 'This is the account authorized to manage your delivery destinations. Linking alone does not share books.' : 'Verify this Chapter account in a private Telegram chat. Linking does not share any books.'}</p>
    </div>
    {connected && <div className="telegram-identity-details" role="status">
      <strong>{identity?.displayName || 'Telegram connected'}</strong>{identity?.username ? <span> @{identity.username.replace(/^@/, '')}</span> : null}
      <dl><div><dt>Linked</dt><dd>{formatWhen(linkedAt)}</dd></div><div><dt>Last verified</dt><dd>{formatWhen(identity?.lastVerifiedAt)}</dd></div></dl>
      {hasAttention && <p className="telegram-attention">Telegram needs attention. Reconnect only if this is no longer the account you intend to use.</p>}
    </div>}
    {!connected && !link && <button className="telegram-primary" disabled={busy !== null} onClick={connect}>{busy === 'link' ? 'Creating connection link…' : 'Connect Telegram'}</button>}
    {!connected && link && remaining > 0 && <div className="telegram-link-panel space-y-3">
      <div><p className="font-semibold">Verify in Telegram</p><p className="text-natural-muted">Open the bot, press Start, then return here. This link expires in {expiryLabel(remaining)}.</p></div>
      <div className="telegram-actions"><a className="telegram-primary telegram-action-link" href={link.url} target="_blank" rel="noreferrer" onClick={() => setNotice('Telegram opened. Return here after pressing Start, then check the connection.')}>Open Telegram</a><button className="telegram-secondary" onClick={copyLink}>Copy connection link</button><button className="telegram-secondary" disabled={busy !== null} onClick={check}>{busy === 'check' ? 'Checking…' : 'Check connection'}</button></div>
    </div>}
    {!connected && link && remaining === 0 && <button className="telegram-primary" disabled={busy !== null} onClick={connect}>{busy === 'link' ? 'Creating connection link…' : 'Generate new link'}</button>}
    {connected && <div className="telegram-actions"><button className="telegram-secondary" disabled={busy !== null} onClick={() => setReconnectOpen(true)}>Reconnect</button><button className="telegram-secondary" disabled={busy !== null} onClick={() => setDisconnectOpen(true)}>{busy === 'disconnect' ? 'Disconnecting…' : 'Disconnect Telegram'}</button></div>}
    {reconnectOpen && <div className="telegram-confirm" role="dialog" aria-modal="false" aria-labelledby="telegram-reconnect-title"><h3 id="telegram-reconnect-title">Reconnect Telegram?</h3><p>Reconnect creates a fresh one-use link. It does not activate delivery or alter your destinations.</p><div className="telegram-actions"><button className="telegram-primary" onClick={() => { setReconnectOpen(false); void connect(); }}>Create new link</button><button className="telegram-secondary" onClick={() => setReconnectOpen(false)}>Cancel</button></div></div>}
    {disconnectOpen && <div className="telegram-confirm" role="dialog" aria-modal="false" aria-labelledby="telegram-disconnect-title"><h3 id="telegram-disconnect-title">Disconnect this Telegram account?</h3><p>{disconnectImpact}</p><div className="telegram-actions"><button className="telegram-danger" disabled={busy !== null} onClick={disconnect}>Disconnect account</button><button className="telegram-secondary" onClick={() => setDisconnectOpen(false)}>Keep connected</button></div></div>}
    {notice && <p className="telegram-notice" role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

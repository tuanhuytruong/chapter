import React, { useEffect, useState } from 'react';
import { telegramRequest } from './IdentityCard';
import ScheduleEditor from './ScheduleEditor';
import type { SubscriptionConfig, TelegramBook, TelegramDestination } from './types';
import { destinationStateLabel, formatWhen } from './types';

export default function DestinationCard({ destination, books, onChange, testSendEnabled }: {
  destination: TelegramDestination;
  books: TelegramBook[];
  onChange: () => Promise<unknown> | void;
  testSendEnabled: boolean;
}) {
  const [config, setConfig] = useState<SubscriptionConfig | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<'check' | 'save' | 'test' | 'remove' | null>(null);

  const loadConfig = async () => {
    const next = await telegramRequest(`/destinations/${destination.id}/config`);
    setConfig(next);
    return next;
  };

  useEffect(() => { if (expanded) void loadConfig().catch(requestError => setError(requestError.message)); }, [destination.id, expanded]);
  const act = async (kind: NonNullable<typeof busy>, operation: () => Promise<void>) => {
    setBusy(kind); setError(''); setNotice('');
    try { await operation(); } catch (requestError: any) { setError(requestError.message || 'Telegram action unavailable.'); } finally { setBusy(null); }
  };
  const state = destinationStateLabel(destination.state, destination.health);
  const canTest = testSendEnabled && state === 'Ready';

  return <section className="telegram-destination-card" aria-labelledby={`telegram-destination-${destination.id}`}>
    <div className="telegram-destination-summary">
      <div><h3 id={`telegram-destination-${destination.id}`} className="font-bold break-words">{destination.label}</h3><p className="text-natural-muted">{destination.type}{destination.topic || Number(destination.thread_id) ? ' · topic' : ''}</p></div>
      <span className="telegram-state" data-state={state.toLowerCase().replaceAll(' ', '-')}>{state}</span>
    </div>
    <dl className="telegram-destination-facts">
      <div><dt>Books</dt><dd>{destination.bookCount ?? config?.grants?.length ?? 0}</dd></div>
      <div><dt>Schedule</dt><dd>{destination.scheduleSummary || (config?.subscription?.enabled ? 'Enabled' : 'Paused')}</dd></div>
      <div><dt>Next run</dt><dd>{formatWhen(destination.nextRunAt || config?.subscription?.next_run_at)}</dd></div>
      <div><dt>Last check</dt><dd>{formatWhen(destination.checkedAt || destination.last_health_check_at)}</dd></div>
      <div><dt>Last test</dt><dd>{destination.lastTestOutcome || 'Not sent'}</dd></div>
    </dl>
    <div className="telegram-actions">
      <button className="telegram-secondary" disabled={busy !== null} onClick={() => void act('check', async () => { await telegramRequest(`/destinations/${destination.id}/check`, 'POST'); setNotice('Permissions checked. This did not change the schedule.'); await onChange(); })}>{busy === 'check' ? 'Checking permissions…' : 'Check permissions'}</button>
      <button className="telegram-secondary" disabled={busy !== null || !canTest} title={canTest ? undefined : 'Content-free tests are unavailable until this destination is ready and the server test gate is enabled.'} onClick={() => void act('test', async () => { await telegramRequest(`/destinations/${destination.id}/test`, 'POST'); setNotice('Test requested. Check Telegram for the fixed content-free message.'); await onChange(); })}>{busy === 'test' ? 'Testing…' : 'Send test (no book content)'}</button>
      <button className="telegram-secondary" aria-expanded={expanded} aria-controls={`telegram-config-${destination.id}`} onClick={() => setExpanded(value => !value)}>{expanded ? 'Hide configuration' : 'Configure'}</button>
      <button className="telegram-secondary" disabled={busy !== null} onClick={() => setRemoveOpen(true)}>Remove destination</button>
    </div>
    {!testSendEnabled && <p className="telegram-muted-note">Content-free testing is currently off. Scheduling and sending remain controlled separately.</p>}
    {expanded && <div id={`telegram-config-${destination.id}`} className="telegram-config-panel">{config ? <ScheduleEditor books={books} config={config} busy={busy !== null} onSave={async values => act('save', async () => {
      try {
        const result = await telegramRequest(`/destinations/${destination.id}/subscription`, 'PUT', values);
        setConfig(current => current ? { ...current, subscription: { ...current.subscription, ...result, enabled: values.enabled } } : current);
        setNotice(values.enabled ? 'Saved. The server controls whether any delivery can run.' : 'Saved and paused. No delivery was enabled.');
        await onChange();
      } catch (requestError: any) {
        if (requestError.message === 'STALE_REVISION') setError('This destination changed elsewhere. Reload the configuration, review it, and save again.');
        else throw requestError;
      }
    })} /> : <p role="status">Loading configuration…</p>}</div>}
    {removeOpen && <div className="telegram-confirm" role="dialog" aria-modal="false" aria-labelledby={`remove-destination-${destination.id}`}><h4 id={`remove-destination-${destination.id}`}>Remove {destination.label}?</h4><p>This removes only this destination, pauses its schedule, and cancels unsent work. Existing messages and history cannot be recalled.</p><div className="telegram-actions"><button className="telegram-danger" disabled={busy !== null} onClick={() => void act('remove', async () => { await telegramRequest(`/destinations/${destination.id}`, 'DELETE', { confirm: 'remove' }); setRemoveOpen(false); setNotice('Destination removed.'); await onChange(); })}>Remove destination</button><button className="telegram-secondary" onClick={() => setRemoveOpen(false)}>Cancel</button></div></div>}
    {notice && <p className="telegram-notice" role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

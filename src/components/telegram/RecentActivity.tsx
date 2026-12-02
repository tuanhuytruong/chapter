import React, { useEffect, useState } from 'react';
import { telegramRequest } from './IdentityCard';
import { formatWhen } from './types';

type Activity = { id: string; event_type?: string; type?: string; occurred_at?: string; occurredAt?: string; destination_label?: string; destinationLabel?: string; outcome?: string; recovery?: string; cursor?: string };
const filters = ['All', 'Connection', 'Destinations', 'Tests', 'Deliveries'];
const groupFor = (event: Activity) => {
  const type = event.event_type || event.type || '';
  if (/identity|connect/i.test(type)) return 'Connection';
  if (/destination|subscription|permission/i.test(type)) return 'Destinations';
  if (/test/i.test(type)) return 'Tests';
  return 'Deliveries';
};
const describe = (event: Activity) => {
  const type = (event.event_type || event.type || 'activity').replaceAll('_', ' ');
  return type.charAt(0).toUpperCase() + type.slice(1);
};

export default function RecentActivity() {
  const [rows, setRows] = useState<Activity[]>([]);
  const [filter, setFilter] = useState('All');
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async (before?: string | null) => {
    setLoading(true); setError('');
    try {
      const response = await telegramRequest(`/activity?limit=20${before ? `&before=${encodeURIComponent(before)}` : ''}`);
      const next = Array.isArray(response) ? response : response.events || response.rows || [];
      setRows(current => before ? [...current, ...next] : next);
      setCursor(response.nextCursor || response.next_cursor || null);
    } catch (requestError: any) {
      setError(requestError.message === 'NOT_FOUND' ? 'Recent activity will appear after the Telegram management update is available.' : requestError.message || 'Could not load recent activity.');
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const visible = rows.filter(row => filter === 'All' || groupFor(row) === filter);
  return <section className="telegram-activity" aria-labelledby="telegram-activity-title">
    <div><h2 id="telegram-activity-title" className="text-lg font-bold">Recent activity</h2><p className="text-natural-muted">The latest management and delivery outcomes. Book content and internal errors are never shown here.</p></div>
    <div className="telegram-filters" role="group" aria-label="Filter recent Telegram activity">{filters.map(item => <button key={item} className="telegram-secondary" aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}</div>
    {error && <p role="alert">{error}</p>}
    {loading && !rows.length && <p role="status">Loading recent activity…</p>}
    {!loading && !error && !visible.length && <p className="telegram-muted-note">No {filter === 'All' ? '' : filter.toLocaleLowerCase() + ' '}activity yet.</p>}
    <ol className="telegram-activity-list">{visible.map(row => <li key={row.id}><div><strong>{describe(row)}</strong>{(row.destination_label || row.destinationLabel) && <span> · {row.destination_label || row.destinationLabel}</span>}<p>{formatWhen(row.occurred_at || row.occurredAt)}</p></div><div><span className="telegram-state" data-state={row.outcome || 'unknown'}>{row.outcome || 'Recorded'}</span>{row.recovery && <p className="telegram-recovery">{row.recovery}</p>}</div></li>)}</ol>
    {cursor && <button className="telegram-secondary" disabled={loading} onClick={() => void load(cursor)}>{loading ? 'Loading…' : 'Load more activity'}</button>}
  </section>;
}

import React, { useEffect, useMemo, useState } from 'react';
import type { SubscriptionConfig, TelegramBook } from './types';

const weekdays = [
  { value: 1, label: 'Mon' }, { value: 2, label: 'Tue' }, { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' }, { value: 5, label: 'Fri' }, { value: 6, label: 'Sat' }, { value: 7, label: 'Sun' },
];

type Values = { books: string[]; consent: boolean; local_time: string; timezone: string; enabled: boolean; days_of_week: number[]; revision?: number };

export default function ScheduleEditor({ books, config, onSave, busy }: {
  books: TelegramBook[];
  config: SubscriptionConfig | null;
  onSave: (values: Values) => Promise<void>;
  busy: boolean;
}) {
  const subscription = config?.subscription;
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [consent, setConsent] = useState(false);
  const [time, setTime] = useState('20:00');
  const [timezone, setTimezone] = useState('Asia/Bangkok');
  const [enabled, setEnabled] = useState(false);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);

  useEffect(() => {
    setSelected(config?.grants?.map(grant => grant.book_id) || []);
    setTime(subscription?.local_time || '20:00');
    setTimezone(subscription?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    setEnabled(Boolean(subscription?.enabled));
    setDays(subscription?.days_of_week?.length ? subscription.days_of_week : [1, 2, 3, 4, 5, 6, 7]);
  }, [config]);

  const visibleBooks = useMemo(() => books.filter(book => book.title.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [books, query]);
  const selectedCount = selected.length;
  const toggleBook = (id: string, checked: boolean) => setSelected(current => checked ? [...new Set([...current, id])] : current.filter(value => value !== id));
  const toggleDay = (day: number) => setDays(current => current.includes(day) ? current.filter(value => value !== day) : [...current, day].sort());
  const canEnable = selectedCount > 0 && days.length > 0;

  return <div className="telegram-editor space-y-4">
    <fieldset disabled={busy} className="space-y-3"><legend className="font-bold">Books and consent</legend>
      <p className="text-natural-muted">Choose only the books you permit for this destination. Recipients can retain messages already delivered; removing a book only stops future delivery.</p>
      <div className="telegram-book-tools"><label>Search books<input aria-label="Search books" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search your books" /></label><span role="status">{selectedCount} selected</span><button type="button" className="telegram-secondary" onClick={() => setSelected(visibleBooks.map(book => book.id))}>Select visible</button><button type="button" className="telegram-secondary" onClick={() => setSelected([])}>Clear selection</button></div>
      <div className="telegram-book-list">{visibleBooks.length ? visibleBooks.map(book => <label key={book.id} className="telegram-book-option"><input type="checkbox" checked={selected.includes(book.id)} onChange={event => toggleBook(book.id, event.target.checked)} /><span>{book.title}</span></label>) : <p className="text-natural-muted">No matching active books.</p>}</div>
      <label className="telegram-check"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /><span>I explicitly consent to publish summaries from the selected books to this destination.</span></label>
    </fieldset>
    <fieldset disabled={busy} className="space-y-3"><legend className="font-bold">Schedule</legend>
      <div className="telegram-weekdays" role="group" aria-label="Delivery weekdays">{weekdays.map(day => <label key={day.value}><input type="checkbox" checked={days.includes(day.value)} onChange={() => toggleDay(day.value)} /><span>{day.label}</span></label>)}</div>
      <div className="telegram-form-grid"><label>Local time<input aria-label="Local time" type="time" value={time} onChange={event => setTime(event.target.value)} /></label><label>IANA timezone<input aria-label="IANA timezone" value={timezone} onChange={event => setTimezone(event.target.value)} /></label></div>
      <label className="telegram-check"><input type="checkbox" checked={enabled} disabled={!canEnable} onChange={event => setEnabled(event.target.checked)} /><span>Enable this schedule</span></label>
      {!selectedCount && <p className="telegram-muted-note">Select at least one book before a schedule can be enabled. Saving now keeps this destination paused.</p>}
      {!days.length && <p className="telegram-muted-note">Choose at least one weekday before enabling a schedule.</p>}
      {subscription?.next_run_at && <p className="telegram-muted-note">Server preview: {new Date(subscription.next_run_at).toLocaleString()}</p>}
    </fieldset>
    <button className="telegram-primary" disabled={busy || (selectedCount > 0 && !consent)} onClick={() => void onSave({ books: selected, consent, local_time: time, timezone, enabled: enabled && canEnable, days_of_week: days, revision: subscription?.revision })}>{busy ? 'Saving…' : 'Save books and schedule'}</button>
  </div>;
}

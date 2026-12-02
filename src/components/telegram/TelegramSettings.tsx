import React, { useCallback, useEffect, useRef, useState } from 'react';
import './telegram.css';
import IdentityCard, { telegramRequest } from './IdentityCard';
import DestinationCard from './DestinationCard';
import DestinationManager from './DestinationManager';
import RecentActivity from './RecentActivity';
import TelegramOverview from './TelegramOverview';
import BotCommandGuide from './BotCommandGuide';
import type { TelegramBook, TelegramStatus } from './types';

export default function TelegramSettings({ owner }: { owner: string }) {
  return <OwnerTelegramSettings key={owner} owner={owner} />;
}

// A remount plus monotonic generation fences every response to the authenticated
// owner that initiated it. Late owner A data cannot update owner B's screen.
function OwnerTelegramSettings({ owner }: { owner: string }) {
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [books, setBooks] = useState<TelegramBook[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    const requestGeneration = ++generation.current;
    setError('');
    try {
      const [nextStatus, nextBooks] = await Promise.all([
        telegramRequest('/status'),
        fetch('/api/books').then(response => response.ok ? response.json() : []),
      ]);
      if (requestGeneration !== generation.current) return;
      setStatus(nextStatus);
      setBooks(Array.isArray(nextBooks) ? nextBooks : nextBooks.books || []);
    } catch (requestError: any) {
      if (requestGeneration !== generation.current) return;
      setError(requestError.message || 'Telegram delivery is currently unavailable.');
    } finally {
      if (requestGeneration === generation.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setStatus(null); setBooks([]); setLoading(true); setError('');
    void refresh();
    return () => { generation.current++; };
  }, [owner, refresh]);

  if (loading && !status) return <div className="space-y-5 text-sm" data-telegram-settings><p role="status">Loading Telegram delivery status…</p></div>;
  if (error && !status) return <div className="space-y-5 text-sm" data-telegram-settings><p role="alert">{error}</p><button className="telegram-secondary" onClick={() => void refresh()}>Retry status</button></div>;
  if (!status) return null;
  const destinations = status.destinations || [];
  const connected = Boolean(status.connected);
  const testSendEnabled = Boolean(status.capabilities?.testSendEnabled);

  return <div className="space-y-5 text-sm" data-telegram-settings>
    <section className="space-y-2">
      <div className="space-y-1"><h2 className="text-xl font-bold">Telegram delivery</h2><p className="text-natural-muted">Manage where selected reading summaries may be delivered. Configuration does not turn delivery on.</p></div>
      <p className="telegram-safe-state" role="status">{status.capabilities?.senderEnabled || status.senderEnabled ? 'Delivery remains subject to server controls.' : 'Sending is off. You can safely review and configure destinations.'}</p>
    </section>
    {error && <p role="alert">{error}</p>}
    <TelegramOverview status={status} />
    <IdentityCard connected={connected} identity={status.identity} onChange={refresh} />
    {connected && <>
      <section className="telegram-destinations space-y-4" aria-labelledby="telegram-destinations-title">
        <div><h2 id="telegram-destinations-title" className="text-lg font-bold">Delivery destinations</h2><p className="text-natural-muted">Each destination has its own permissions, book consent, and schedule.</p></div>
        {!destinations.length && <p className="telegram-muted-note" role="status">No destinations yet. Add one below; connecting Telegram alone does not share books.</p>}
        {destinations.map(destination => <DestinationCard key={destination.id} destination={destination} books={books} onChange={refresh} testSendEnabled={testSendEnabled} />)}
      </section>
      <DestinationManager onChange={refresh} />
      <RecentActivity />
      <BotCommandGuide />
    </>}
  </div>;
}

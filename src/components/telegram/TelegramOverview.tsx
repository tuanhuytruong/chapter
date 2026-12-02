import React from 'react';
import type { TelegramStatus } from './types';
import { formatWhen } from './types';

export default function TelegramOverview({ status }: { status: TelegramStatus }) {
  const destinations = status.destinations || [];
  const summary = status.summary || {};
  const active = summary.activeCount ?? destinations.filter(d => d.state === 'active').length;
  const attention = summary.attentionCount ?? destinations.filter(d => d.health === 'attention' || d.state === 'attention').length;
  const count = summary.destinationCount ?? destinations.length;
  const next = summary.nextDeliveryAt;
  const senderOn = status.capabilities?.senderEnabled ?? status.senderEnabled ?? false;
  const schedulerOn = status.capabilities?.schedulerEnabled ?? status.schedulerEnabled ?? false;
  return <section className="telegram-overview" aria-labelledby="telegram-overview-title">
    <div><h2 id="telegram-overview-title" className="text-lg font-bold">Delivery overview</h2><p className="text-natural-muted">Review destination readiness without exposing book content.</p></div>
    <dl>
      <div><dt>Destinations</dt><dd>{count}</dd></div>
      <div><dt>Ready</dt><dd>{active}</dd></div>
      <div><dt>Needs attention</dt><dd>{attention}</dd></div>
      <div className="telegram-overview-next"><dt>Next delivery</dt><dd>{next ? formatWhen(next) : 'No scheduled delivery'}</dd></div>
    </dl>
    <p className="telegram-safe-state" role="status">{senderOn && schedulerOn ? 'Delivery is controlled by server settings.' : 'Configuration is available. Sending and scheduling are currently off.'}</p>
  </section>;
}

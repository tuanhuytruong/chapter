export type TelegramCapabilities = {
  senderEnabled?: boolean;
  schedulerEnabled?: boolean;
  testSendEnabled?: boolean;
};

export type TelegramIdentity = {
  displayName?: string;
  username?: string | null;
  linkedAt?: string;
  linked_at?: string;
  lastSeenAt?: string | null;
  lastVerifiedAt?: string | null;
  health?: 'healthy' | 'attention' | 'unknown' | string;
};

export type TelegramDestination = {
  id: string;
  label: string;
  type: 'private' | 'group' | 'supergroup' | 'channel' | string;
  thread_id?: string | number | null;
  topic?: boolean;
  state?: 'active' | 'paused' | 'attention' | 'revoked' | string;
  health?: 'healthy' | 'attention' | 'unknown' | string;
  checkedAt?: string | null;
  last_health_check_at?: string | null;
  bookCount?: number;
  scheduleSummary?: string | null;
  nextRunAt?: string | null;
  lastDeliveryAt?: string | null;
  lastTestOutcome?: string | null;
};

export type TelegramStatus = {
  available?: boolean;
  connected: boolean;
  identity?: TelegramIdentity | null;
  destinations?: TelegramDestination[];
  summary?: {
    destinationCount?: number;
    activeCount?: number;
    attentionCount?: number;
    nextDeliveryAt?: string | null;
  };
  capabilities?: TelegramCapabilities;
  senderEnabled?: boolean;
  schedulerEnabled?: boolean;
};

export type TelegramBook = { id: string; title: string; status?: string };

export type SubscriptionConfig = {
  grants?: { book_id: string }[];
  subscription?: {
    local_time?: string;
    timezone?: string;
    enabled?: boolean;
    days_of_week?: number[];
    revision?: number;
    next_run_at?: string | null;
  } | null;
};

export const formatWhen = (value?: string | null) => {
  if (!value) return 'Not available';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleString();
};

export const destinationStateLabel = (state?: string, health?: string) => {
  if (state === 'revoked') return 'Removed';
  if (health === 'attention' || state === 'attention') return 'Needs attention';
  if (state === 'paused') return 'Paused';
  return 'Ready';
};

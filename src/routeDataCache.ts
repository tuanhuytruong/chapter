/** Display-only RAM cache. Authorization and mutation permissions never use it. */
type Entry<T> = { value?: T; expires: number; pending?: Promise<T>; generation: number };
export class RouteDataCache {
  private owner: string | null = null;
  private generation = 0;
  private authGeneration = 0;
  private accessListeners = new Set<() => void>();
  authToken() { return { owner: this.owner, generation: this.authGeneration }; }
  isCurrentAuth(token: ReturnType<RouteDataCache['authToken']>) { return token.owner === this.owner && token.generation === this.authGeneration; }
  subscribeAccessDenied(listener: () => void) { this.accessListeners.add(listener); return () => { this.accessListeners.delete(listener); }; }
  denyAccess(token: ReturnType<RouteDataCache['authToken']>) {
    if (!this.isCurrentAuth(token)) return;
    this.clear();
    this.accessListeners.forEach(listener => listener());
  }
  private scopes = new Map<string, Map<string, Entry<unknown>>>();
  constructor(private now = () => Date.now(), private ttl = 30_000, private capacity = 2) {}
  setOwner(owner: string | null) { if (owner !== this.owner) { this.authGeneration++; this.clear(); this.owner = owner; } }
  clear() { this.generation++; this.scopes.clear(); }
  invalidate() { this.clear(); }
  private entries(owner: string, scope: string) {
    if (owner !== this.owner) throw new Error('Cache owner changed');
    let entries = this.scopes.get(scope);
    if (!entries) {
      if (this.scopes.size >= this.capacity) this.scopes.delete(this.scopes.keys().next().value!);
      entries = new Map(); this.scopes.set(scope, entries);
    }
    return entries;
  }
  get<T>(owner: string, scope: string, resource: string): T | undefined {
    if (owner !== this.owner) return undefined;
    const entry = this.scopes.get(scope)?.get(resource);
    return entry && entry.expires > this.now() ? entry.value as T | undefined : undefined;
  }
  load<T>(owner: string, scope: string, resource: string, loader: () => Promise<T>): Promise<T> {
    // Always reject asynchronously at the public loader boundary, preserving
    // the shared promise identity for valid in-flight deduplication.
    if (owner !== this.owner) return Promise.reject(new Error('Cache owner changed'));
    const entries = this.entries(owner, scope);
    const old = entries.get(resource) as Entry<T> | undefined;
    if (old?.pending) return old.pending;
    const generation = this.generation;
    const entry: Entry<T> = { value: old?.value, expires: old?.expires ?? 0, generation };
    const valid = () => generation === this.generation && owner === this.owner && this.scopes.get(scope) === entries;
    const pending = Promise.resolve().then(loader).then(value => {
      if (!valid()) throw new Error('Cache request superseded');
      entry.value = value; entry.expires = this.now() + this.ttl; return value;
    }).catch(error => {
      if (valid() && (error?.status === 401 || error?.status === 403)) this.clear();
      throw error;
    }).finally(() => { if (valid() && entries.get(resource) === entry) entry.pending = undefined; });
    entry.pending = pending; entries.set(resource, entry); return pending;
  }
}
export const libraryCache = new RouteDataCache();

import assert from 'node:assert/strict';
import { hash } from '../src/telegram/repository.js';
import { identityLinkEnvironment } from '../src/telegram/webhook.js';

const token = 'routing-token-abcdefghijklmnopqrstuvwxyz';
let seen: unknown[] = [];
const devPool: any = {
  query: async (sql: string, params: unknown[]) => {
    seen = [sql, params];
    return { rowCount: 1, rows: [{ environment: 'dev' }] };
  },
};
assert.equal(await identityLinkEnvironment(devPool, token), 'dev');
assert.match(String(seen[0]), /purpose='identity'/);
assert.equal((seen[1] as unknown[])[0], hash(token));
assert(!String(seen[0]).includes(token));

const prdPool: any = { query: async () => ({ rowCount: 1, rows: [{ environment: 'prd' }] }) };
assert.equal(await identityLinkEnvironment(prdPool, token), 'prd');

const ambiguousPool: any = { query: async () => ({ rowCount: 2, rows: [{ environment: 'dev' }, { environment: 'prd' }] }) };
assert.equal(await identityLinkEnvironment(ambiguousPool, token), null);

const noMatchPool: any = { query: async () => ({ rowCount: 0, rows: [] }) };
assert.equal(await identityLinkEnvironment(noMatchPool, token), null);

const invalidPool: any = { query: async () => ({ rowCount: 1, rows: [{ environment: 'other' }] }) };
assert.equal(await identityLinkEnvironment(invalidPool, token), null);

console.log('PASS shared-bot /start routing accepts only a unique dev/prd token match');

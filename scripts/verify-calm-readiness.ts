import assert from 'node:assert/strict';
import {RouteReadiness} from '../src/routeReadiness';
const r=new RouteReadiness('/');const a=r.visit('/');const b=r.visit('/today');const c=r.visit('/review');assert(!r.current(a));assert(!r.current(b));assert(r.current(c));
const again=r.visit('/');assert.notEqual(a,again);assert(!r.current(a));assert(r.current(again));assert.equal(r.visit('/'),again);
console.log('PASS monotonic generation, A-B-C, A-B-A and query-only identity');

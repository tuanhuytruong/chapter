import assert from 'node:assert/strict';
import {hash} from '../src/telegram/repository.js';
import {identityLinkEnvironment} from '../src/telegram/webhook.js';

const token='routing-token-abcdefghijklmnopqrstuvwxyz';
let seen:any[]=[];
const pool:any={query:async(sql:string,params:any[])=>{seen=[sql,params];return {rowCount:1,rows:[{environment:'dev'}]};}};
assert.equal(await identityLinkEnvironment(pool,token),'dev');
assert.match(seen[0],/purpose='identity'/);
assert.equal(seen[1][0],hash(token));
assert(!seen[0].includes(token));
const ambiguous:any={query:async()=>({rowCount:2,rows:[{environment:'dev'},{environment:'prd'}]})};
assert.equal(await identityLinkEnvironment(ambiguous,token),null);
const invalid:any={query:async()=>({rowCount:1,rows:[{environment:'other'}]})};
assert.equal(await identityLinkEnvironment(invalid,token),null);
console.log('PASS shared-bot identity links route by unique pending environment without exposing raw tokens');

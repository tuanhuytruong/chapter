import assert from 'node:assert/strict';
import {getUiPreviewMode,getUiNavigationMode,isNousaPreview,originalUrl,internalPreviewDestination} from '../src/uiPreview';
const base={hostname:'chapter-dev.srv.io.vn',pathname:'/',search:'?uiPreview=calm'};
assert.equal(getUiPreviewMode(base),'calm');assert.equal(isNousaPreview(base),false);
for(const search of ['', '?q=hello'])assert.equal(getUiPreviewMode({...base,search}),'calm');
for(const search of ['?uiPreview=calm&uiPreview=calm','?uiPreview=original&uiPreview=calm','?uiPreview=other','?uiPreview=','?uiPreview=original'])assert.equal(getUiPreviewMode({...base,search}),null);
for(const search of ['', '?uiPreview=original','?uiPreview=nousa','?uiPreview=calm','?uiPreview=other','?uiPreview=calm&uiPreview=calm']) {
  assert.equal(getUiPreviewMode({...base,hostname:'chapter.srv.io.vn',search,localDevelopment:true}),null);
  assert.equal(getUiNavigationMode({...base,hostname:'chapter.srv.io.vn',search}),null);
}
for(const pathname of ['/login','/api/books','/unknown'])assert.equal(getUiPreviewMode({...base,pathname,search:''}),null);
assert.equal(getUiPreviewMode({...base,hostname:'localhost',localDevelopment:true,search:''}),'calm');
assert.equal(getUiPreviewMode({...base,hostname:'localhost',search:''}),null);
assert.equal(getUiPreviewMode({...base,search:'?uiPreview=nousa'}),'nousa');
assert.equal(getUiNavigationMode({...base,search:'?uiPreview=original'}),'original');
assert.equal(originalUrl('/','?q=hello&uiPreview=calm&sort=title','#x'),'/?q=hello&uiPreview=original&sort=title#x');
for(const mode of ['calm','nousa','original'] as const)assert.deepEqual(internalPreviewDestination({pathname:'/today',search:'?q=x',hash:'#a',state:{from:'fixture'}},mode),{pathname:'/today',search:`?q=x&uiPreview=${mode}`,hash:'#a',state:{from:'fixture'}});
console.log('PASS DEV default Calm, explicit Original/Nousa, malformed modes, PRD exclusion and navigation state');

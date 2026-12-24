import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const source = readFileSync(new URL('../../src/scripts/core/uploads.js', import.meta.url), 'utf8');
function setup(scan) {
  const window = { JarcadeAuth: { getToken: () => 'fixture', getUser: () => ({id:'fixture'}) }, location: {origin:'https://jarcade.vercel.app'}, dispatchEvent(){} };
  const game = {id:'waiting', userId:'fixture', name:'Fixture', status:'scan_pending', storageKey:'uploads/pending/_scan_pending/id.jar'};
  vm.runInNewContext(source, { window, document:{readyState:'loading', addEventListener(){}}, FormData, CustomEvent:class{}, fetch:async (url)=>{
    if (url.endsWith('/scan')) return {status:202,ok:true,json:async()=>({ok:true,scan})};
    return {ok:true,json:async()=>({games:[game]})};
  } });
  return window.JarcadeUploads;
}
test('deferred scan is explicit and never grants preview access', async ()=>{
  const api=setup('pending');
  const result=await api.scanUpload(new File(['fixture'],'fixture.jar'));
  assert.equal(result.state,'pending');
  await api.syncFromServer();
  assert.equal(api.getMine()[0].status,'Awaiting safety scan');
  await assert.rejects(api.play('waiting'),/awaiting a safety scan/);
});

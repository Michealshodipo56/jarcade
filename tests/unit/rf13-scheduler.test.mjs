import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const script = readFileSync(new URL('../../java/bld/j2me.js', import.meta.url), 'utf8');
const selector = script.match(/function executionWindowTime\(\) \{[\s\S]+?\n    \}/)?.[0];
assert.ok(selector);
const expected = {adaptive: '1', archiveProfile: '1', canvasSize: 'size-480x800', midletClassName: 'GloftRF13'};
function budget(config, primaryPointerIsTouch = false) {
  return runInNewContext(selector + '\nexecutionWindowTime();', {config, primaryPointerIsTouch, MAX_WINDOW_EXECUTION_TIME: 80});
}
test('480×800 RF13 gets more frequent opportunities to process browser input', () => {
  assert.equal(budget(expected), 24);
});
test('other launches retain the previous scheduler budget', () => {
  for (const [key,value] of Object.entries({adaptive:'0', archiveProfile:'0', canvasSize:'size-240x320', midletClassName:'AnotherGame'})) {
    assert.equal(budget({...expected,[key]:value}), 80);
  }
  assert.equal(budget({}),80);
});

test('adaptive players yield more often for a coarse primary pointer, not desktop mouse', () => {
  assert.equal(budget({adaptive:'1'}, true), 32);
  assert.equal(budget({adaptive:'1'}, false), 80);
  assert.equal(budget({adaptive:'0'}, true), 80);
  assert.equal(budget(expected, true), 24);
});

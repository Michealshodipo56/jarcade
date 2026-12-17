import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../../java/bld/main-all.js', import.meta.url), 'utf8');
const start = source.indexOf('  var adaptiveInput =');
const end = source.indexOf('  Native["com/sun/midp/midletsuite/MIDletSuiteStorage.suiteIdToString', start);
assert.ok(start >= 0 && end > start);
const piece = source.slice(start, end);
const exact = '54c8413e22bb1fe547ab77b670fcf05b2bb81617c89014a2d0ad5c5a63f3decb';

function canvasInput(fingerprint = exact) {
  const eventTarget = () => {
    const events = new Map();
    return {
      addEventListener: (name, handler) => events.set(name, handler),
      fire: (type, {pointerType = 'touch', pointerId = 1, clientX = 16} = {}) =>
        events.get(type)?.({type,pointerType,pointerId,clientX,clientY:20,button:0,preventDefault(){}}),
    };
  };
  const deviceCanvas = Object.assign(eventTarget(), {
    width:800, height:480, setPointerCapture(){},
    getBoundingClientRect:()=>({left:0,top:0,width:800,height:480}),
  });
  const events = [], timers = new Map(), window = eventTarget();
  let now = 0, id = 0;
  runInNewContext(piece,{
    deviceCanvas, window, document:{...eventTarget(),documentElement:{}},
    location:{search:'?archiveFingerprint='+fingerprint},
    config:{adaptive:'1'}, URLSearchParams,
    JarcadeAdaptivePlayer:{point:(x,y)=>({x,y}),rotation:()=>0},
    sendPenEvent:(p,type)=>events.push([type,p.x]),
    sendGestureEvent:(p,_,type)=>events.push([type,p.x]),
    PRESSED:'press', RELEASED:'release', DRAGGED:'drag',
    GESTURE_TAP:'tap', GESTURE_LONG_PRESS:'hold', GESTURE_DRAG:'gesture-drag',
    GESTURE_FLICK:'flick', GESTURE_DROP:'drop',
    performance:{now:()=>now},
    setTimeout:(fn,ms)=>{timers.set(++id,{fn,due:now+ms});return id;},
    clearTimeout:i=>timers.delete(i),
  });
  return {events, fire:deviceCanvas.fire, blur:()=>window.fire('blur'),
    tick(ms){now+=ms;for(const [i,t] of timers)if(t.due<=now){timers.delete(i);t.fn();}}};
}

test('a quick finger tap presses now and releases after the game can sample it', () => {
  const g=canvasInput();
  g.fire('pointerdown');g.tick(20);g.fire('pointerup');g.fire('lostpointercapture');
  assert.deepEqual(g.events,[['press',16]]);
  g.tick(99);
  assert.equal(g.events.length,1);
  g.tick(1);
  assert.deepEqual(g.events,[['press',16],['release',16],['tap',16]]);
});

test('holds, mouse clicks and other builds release without waiting', () => {
  for (const [signature,pointerType,time] of [[exact,'touch',150],[exact,'mouse',10],['other','touch',10]]) {
    const g=canvasInput(signature);
    g.fire('pointerdown',{pointerType});g.tick(time);g.fire('pointerup',{pointerType});
    assert.deepEqual(g.events,[['press',16],['release',16],['tap',16]]);
  }
});

test('drag and cancellation do not leave a touch pressed', () => {
  const g=canvasInput();
  g.fire('pointerdown');g.fire('pointermove',{clientX:25});g.fire('pointerup',{clientX:30});
  assert.deepEqual(g.events,[['press',16],['drag',25],['gesture-drag',25],['release',30],['drop',30]]);
  g.fire('pointerdown');g.fire('pointerup');g.blur();g.tick(120);
  assert.deepEqual(g.events.slice(-2),[['press',16],['release',16]]);
  g.fire('pointerdown');g.fire('pointercancel');g.tick(120);
  assert.deepEqual(g.events.slice(-2),[['press',16],['release',16]]);
});

test('rapid taps deliver the previous release before the next press', () => {
  const g=canvasInput();
  g.fire('pointerdown');g.fire('pointerup');
  g.fire('pointerdown',{pointerId:2,clientX:40});g.fire('pointerup',{pointerId:2,clientX:40});
  g.tick(120);
  assert.deepEqual(g.events,[['press',16],['release',16],['tap',16],['press',40],['release',40],['tap',40]]);
});

test('the verified Assassin’s Creed III touch build preserves mouse clicks as well', () => {
  const ac3 = '6e0afe6104a629568aa5f41f8bfd19217143e9573c2beb56143da2db8d25a116';
  const g = canvasInput(ac3);
  g.fire('pointerdown',{pointerType:'mouse'});
  g.fire('pointerup',{pointerType:'mouse'});
  assert.deepEqual(g.events,[['press',16]]);
  g.tick(120);
  assert.deepEqual(g.events,[['press',16],['release',16],['tap',16]]);
});

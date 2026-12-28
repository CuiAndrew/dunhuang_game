import test from 'node:test';
import assert from 'node:assert/strict';
import { GameLifecycle } from '../src/lifecycle.js';

// Real production class; emulate only browser APIs unavailable in Node.
// Removing the touch-only gate must break desktop cases; replacing screen
// orientation with viewport ratio must break the soft-keyboard case.
function environment({ width = 1440, height = 900, touch = 0,
  coarse = false, hover = true, anyHover = hover, orientation } = {}) {
  const win = new EventTarget();
  const doc = new EventTarget();
  const orientationTarget = new EventTarget();
  orientationTarget.type = orientation;
  Object.assign(win, {
    innerWidth: width, innerHeight: height,
    navigator: { maxTouchPoints: touch },
    screen: { orientation: orientationTarget },
    location: { search: '' },
    setTimeout, clearTimeout,
  });
  Object.assign(doc, { hidden: false, hasFocus: () => true });
  const media = new Map();
  for (const [query, matches] of [
    ['(pointer: coarse)', coarse], ['(hover: none)', !hover],
    ['(any-hover: hover)', anyHover], ['(pointer: fine)', !coarse],
  ]) {
    const mql = new EventTarget();
    mql.matches = matches;
    media.set(query, mql);
  }
  win.matchMedia = q => media.get(q) ?? { matches: false };
  for (const [key, value] of Object.entries({ window: win, document: doc,
    navigator: win.navigator, screen: win.screen, matchMedia: win.matchMedia,
    innerWidth: width, innerHeight: height, location: win.location })) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const events = [];
  const lifecycle = new GameLifecycle({
    onLandscape: () => events.push('blocked'), onPortrait: () => events.push('allowed'),
    onHidden: () => events.push('hidden'), onVisible: () => events.push('visible'),
  });
  const resize = (w, h, type = win.screen.orientation.type) => {
    win.innerWidth = globalThis.innerWidth = w;
    win.innerHeight = globalThis.innerHeight = h;
    win.screen.orientation.type = type;
    win.dispatchEvent(new Event('resize'));
  };
  return { win, doc, lifecycle, media, events, resize };
}

for (const [w, h] of [[1920,1080], [1440,900], [800,600], [600,400]]) {
  test(`desktop ${w}×${h} is not blocked`, () => {
    const env = environment({ width:w, height:h, orientation:'landscape-primary' });
    assert.equal(env.events.at(-1), 'allowed');
  });
}
test('resizing a desktop between portrait and landscape never blocks it', () => {
  const e = environment({ width:500, height:900 });
  e.resize(1600, 900, 'landscape-primary');
  e.resize(600, 400);
  assert.ok(!e.events.includes('blocked'));
});
test('touch laptop with mouse hover remains usable', () => {
  const e = environment({ touch:10, coarse:false, hover:true, orientation:'landscape-primary' });
  assert.equal(e.events.at(-1), 'allowed');
});
test('hybrid input with any hover device is not forced into portrait', () => {
  const e = environment({ touch:10, coarse:true, hover:false, anyHover:true, orientation:'landscape-primary' });
  assert.equal(e.events.at(-1), 'allowed');
});
test('phone landscape shows protection', () => {
  const e = environment({ width:844, height:390, touch:5, coarse:true, hover:false, orientation:'landscape-primary' });
  assert.equal(e.events.at(-1), 'blocked');
});
test('phone rotation to portrait releases protection', () => {
  const e = environment({ width:844, height:390, touch:5, coarse:true, hover:false, orientation:'landscape-primary' });
  e.resize(390, 844, 'portrait-primary');
  assert.equal(e.events.at(-1), 'allowed');
});
test('tablet landscape still shows protection', () => {
  const e = environment({ width:1366, height:1024, touch:5, coarse:true, hover:false, orientation:'landscape-primary' });
  assert.equal(e.events.at(-1), 'blocked');
});
test('soft keyboard changing viewport ratio does not fake device rotation', () => {
  const e = environment({ width:430, height:300, touch:5, coarse:true, hover:false, orientation:'portrait-primary' });
  assert.equal(e.events.at(-1), 'allowed');
});
test('touch phone without screen orientation API falls back to viewport', () => {
  const e = environment({ width:844, height:390, touch:5, coarse:true, hover:false });
  assert.equal(e.events.at(-1), 'blocked');
});
test('visibility and focus callbacks continue to work', () => {
  const e = environment({ width:600, height:900 });
  e.doc.hidden = true;
  e.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(e.events.at(-1), 'hidden');
  e.doc.hidden = false;
  e.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(e.events.at(-1), 'visible');
});
test('focus does not resume a document that is still hidden',()=>{
 const e=environment();e.doc.hidden=true;e.doc.dispatchEvent(new Event('visibilitychange'));
 e.win.dispatchEvent(new Event('focus'));assert.equal(e.events.at(-1),'hidden');
});
test('visibility alone does not resume an unfocused window',()=>{
 const e=environment();e.win.dispatchEvent(new Event('blur'));e.doc.hidden=true;e.doc.dispatchEvent(new Event('visibilitychange'));
 e.doc.hidden=false;e.doc.dispatchEvent(new Event('visibilitychange'));assert.equal(e.events.at(-1),'hidden');
 e.win.dispatchEvent(new Event('focus'));assert.equal(e.events.at(-1),'visible');
});
test('lifecycle listeners can be disposed',()=>{
 const e=environment();assert.equal(typeof e.lifecycle.dispose,'function');e.lifecycle.dispose();
 const count=e.events.length;e.win.dispatchEvent(new Event('blur'));e.resize(800,400);assert.equal(e.events.length,count);
});

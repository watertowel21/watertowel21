const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'script.js'), 'utf8');

class Element {
  constructor(id) {
    this.id = id; this.handlers = {}; this.children = []; this.attributes = {};
    this.hidden = false; this.scrollTop = 0; this.scrollHeight = 5000; this.clientHeight = 300;
    this.classes = new Set(); this.classList = {add: name => this.classes.add(name)};
  }
  addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); }
  dispatch(type, event = {}) { for (const fn of this.handlers[type] || []) fn(event); }
  setAttribute(key, value) { this.attributes[key] = value; }
  append(...nodes) { for (const node of nodes) node?.fragment ? this.children.push(...node.children) : this.children.push(node); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  get firstElementChild() { return {remove: () => this.children.shift()}; }
  focus() { this.focused = true; }
}

function environment({blockFirst = false, videoCallback = true} = {}) {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const elements = Object.fromEntries(ids.map(id => [id, new Element(id)]));
  const drawn = [], calls = [], animationCallbacks = [], frameCallbacks = [];
  let color = '', gesture = false, cancelledAnimation = 0, clock = 0;
  const ctx = {measureText: () => ({width: 7.2}), fillRect() {},
    set fillStyle(value) { color = value; },
    fillText(character) { if (drawn.length < 5) drawn.push([character, color]); }};
  elements['ascii-canvas'].getContext = () => ctx;
  elements['sample-canvas'].getContext = () => ({drawImage() {}, getImageData(x, y, w, h) {
    const data = new Uint8ClampedArray(w * h * 4);
    data.set([255,255,255,255, 0,0,0,255, 255,0,0,255, 0,255,0,255, 0,0,255,255]);
    return {data};
  }});
  const video = elements['source-video'];
  Object.assign(video, {videoWidth: 752, videoHeight: 648, readyState: 2, duration: 7.033,
    currentTime: 0, paused: true, ended: false, loop: false, muted: true, volume: 0.3,
    play() {
      calls.push({gesture, muted: this.muted, volume: this.volume, loop: this.loop});
      if (blockFirst && calls.length === 1) {
        const error = Error('blocked'); error.name = 'NotAllowedError'; return Promise.reject(error);
      }
      const wasPaused = this.paused; this.paused = false; if (wasPaused) this.dispatch('play');
      return Promise.resolve();
    },
    pause() { this.paused = true; this.dispatch('pause'); },
    load() { this.loaded = true; }});
  if (videoCallback) video.requestVideoFrameCallback = fn => (frameCallbacks.push(fn), frameCallbacks.length);
  elements['main-content'].hidden = true;
  elements['retry-video'].hidden = true;
  elements['media-error'].hidden = true;
  const document = {currentScript: {getAttribute: () => './script.js?v=cover-1'}, hidden: false, handlers: {},
    querySelector: selector => elements[selector.slice(1)], createElement: tag => new Element(tag),
    createTextNode: text => ({textContent: text}), createDocumentFragment: () => Object.assign(new Element('fragment'), {fragment: true}),
    addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); },
    dispatch(type) { for (const fn of this.handlers[type] || []) fn(); }};
  const context = {document, window: {matchMedia: () => ({matches: false})},
    HTMLMediaElement: {HAVE_METADATA: 1, HAVE_CURRENT_DATA: 2}, performance: {now: () => clock},
    requestAnimationFrame: fn => (animationCallbacks.push(fn), animationCallbacks.length),
    cancelAnimationFrame() { cancelledAnimation++; },
    fetch: async url => { assert.equal(url, './script.js?v=cover-1'); return {ok: true, text: async () => script}; },
    console: {error() {}}, Uint8ClampedArray, Number, Math, String};
  vm.runInNewContext(script, context);
  return {elements, video, document, drawn, calls, animationCallbacks, frameCallbacks,
    click(id) { gesture = true; elements[id].dispatch('click'); gesture = false; },
    get cancelledAnimation() { return cancelledAnimation; }, setClock(value) { clock = value; }};
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('relative media assets exist and the cover hides the animation', () => {
  const sources = [...html.matchAll(/(?:src|href)=["']([^"']+)/g)].map(match => match[1]);
  for (const source of sources) {
    assert(source.startsWith('./'), `${source} must be relative`);
    assert(fs.existsSync(path.join(root, source.split('?')[0])), `${source} must exist`);
  }
  assert.match(html, /id="main-content"[^>]*hidden/);
  assert.match(html, /preload="auto" playsinline loop/);
  assert.match(html, /밑에 버튼 눌러보기~\./);
  assert.match(html, /12월도 잘부탁해 사랑해/);
});

test('preloads without playback or rendering before the click', async () => {
  const env = environment();
  env.video.dispatch('loadedmetadata'); env.video.dispatch('loadeddata'); await settle();
  assert.equal(env.calls.length, 0);
  assert.equal(env.video.paused, true);
  assert.equal(env.elements['main-content'].hidden, true);
  assert.equal(env.drawn.length, 0);
  assert.equal(env.elements['source-code'].children.length, 0);
});

test('click directly starts full-volume looping playback before transition', async () => {
  const env = environment();
  env.click('run-program');
  assert.deepEqual(env.calls, [{gesture: true, muted: false, volume: 1, loop: true}]);
  assert.equal(env.elements['main-content'].hidden, false);
  assert(env.elements.cover.classes.has('is-leaving'));
  assert.equal(env.elements['sample-canvas'].width, 108);
  assert.deepEqual(env.drawn, [['@','rgb(255,255,255)'],['.','rgb(0,0,0)'],[':','rgb(255,0,0)'],['#','rgb(0,255,0)'],['.','rgb(0,0,255)']]);
  await settle();
  assert.equal(env.video.paused, false);
  assert.equal(env.elements['retry-video'].hidden, true);
  assert.equal(env.elements['source-code'].children.length, script.split('\n').length);
});

test('blocked playback shows retry and starts again directly on that click', async () => {
  const env = environment({blockFirst: true});
  env.click('run-program'); await settle();
  assert.equal(env.elements['retry-video'].hidden, false);
  env.video.dispatch('loadeddata');
  assert.equal(env.elements['retry-video'].hidden, false, 'loading a frame must not hide retry');
  env.click('retry-video');
  assert.deepEqual(env.calls[1], {gesture: true, muted: false, volume: 1, loop: true});
  await settle();
  assert.equal(env.video.paused, false);
  assert.equal(env.elements['retry-video'].hidden, true);
});

test('a failed preload remains hidden on the cover and is reloaded on click', async () => {
  const env = environment();
  env.video.error = {code: 4}; env.video.dispatch('error');
  assert.equal(env.elements['retry-video'].hidden, true);
  env.click('run-program'); await settle();
  assert.equal(env.video.loaded, true);
  assert.equal(env.calls[0].gesture, true);
});

test('code scrolls at 18px/s after start and invisible rendering stops', async () => {
  const env = environment(); env.click('run-program'); await settle();
  let callback = env.animationCallbacks.shift(); callback(0);
  for (let t = 100; t <= 1000; t += 100) { callback = env.animationCallbacks.shift(); callback(t); }
  assert(Math.abs(env.elements['code-viewport'].scrollTop - 18) < 0.01);
  env.document.hidden = true; env.document.dispatch('visibilitychange');
  assert.equal(env.cancelledAnimation, 0);
  const stale = env.frameCallbacks.shift(); stale(1100, {mediaTime: 1});
  assert.equal(env.frameCallbacks.length, 0);
  env.document.hidden = false; env.document.dispatch('visibilitychange');
  assert.equal(env.frameCallbacks.length, 1);
});

test('older browsers use animation-frame fallback', async () => {
  const env = environment({videoCallback: false}); env.click('run-program'); await settle();
  assert(env.animationCallbacks.length >= 2);
  env.document.hidden = true; env.document.dispatch('visibilitychange');
  assert.equal(env.cancelledAnimation, 1);
});

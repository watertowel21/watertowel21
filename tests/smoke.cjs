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
    this.classList = {add() {}};
  }
  addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); }
  dispatch(type, event = {}) { for (const fn of this.handlers[type] || []) fn(event); }
  setAttribute(key, value) { this.attributes[key] = value; }
  append(...nodes) { for (const node of nodes) node?.fragment ? this.children.push(...node.children) : this.children.push(node); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
}

function environment({blockSound = false, blockMuted = false, videoCallback = true, mobile = false} = {}) {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const elements = Object.fromEntries(ids.map(id => [id, new Element(id)]));
  const drawn = [];
  let color = '', attempts = 0, cancelledAnimation = 0;
  const animationCallbacks = [], frameCallbacks = [];
  let clock = 0;
  const ctx = { measureText: () => ({width: 7.2}), fillRect() {},
    set fillStyle(value) { color = value; },
    fillText(character) { if (drawn.length < 5) drawn.push([character, color]); } };
  elements['ascii-canvas'].getContext = () => ctx;
  elements['sample-canvas'].getContext = () => ({drawImage() {}, getImageData(x, y, w, h) {
    const data = new Uint8ClampedArray(w * h * 4);
    data.set([255,255,255,255, 0,0,0,255, 255,0,0,255, 0,255,0,255, 0,0,255,255]);
    return {data};
  }});
  const video = elements['source-video'];
  Object.assign(video, {videoWidth: 752, videoHeight: 648, readyState: 2, duration: 7.033,
    currentTime: 0, paused: true, ended: false, loop: true, muted: false, userGesture: false,
    play() {
      attempts++;
      if (!this.userGesture && ((!this.muted && blockSound) || (this.muted && blockMuted))) {
        const error = Error('autoplay blocked'); error.name = 'NotAllowedError'; return Promise.reject(error);
      }
      const wasPaused = this.paused; this.paused = false; if (wasPaused) this.dispatch('play');
      return Promise.resolve();
    },
    pause() { this.paused = true; this.dispatch('pause'); },
    load() { this.loaded = true; }});
  if (videoCallback) video.requestVideoFrameCallback = fn => (frameCallbacks.push(fn), frameCallbacks.length);
  elements['enable-sound'].hidden = true; elements['retry-video'].hidden = true;
  const document = { currentScript: {getAttribute: () => './script.js?v=pages-1'}, hidden: false, handlers: {},
    querySelector: selector => elements[selector.slice(1)], createElement: tag => new Element(tag),
    createTextNode: text => ({textContent: text}), createDocumentFragment: () => Object.assign(new Element('fragment'), {fragment: true}),
    addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); },
    dispatch(type) { for (const fn of this.handlers[type] || []) fn(); }};
  const context = {document, window: {matchMedia: query => ({matches: query === '(pointer: coarse)' && mobile})},
    HTMLMediaElement: {HAVE_METADATA: 1, HAVE_CURRENT_DATA: 2}, performance: {now: () => clock},
    requestAnimationFrame: fn => (animationCallbacks.push(fn), animationCallbacks.length),
    cancelAnimationFrame() { cancelledAnimation++; },
    fetch: async url => { assert.equal(url, './script.js?v=pages-1'); return {ok: true, text: async () => script}; },
    console, Uint8ClampedArray, Number, Math, String};
  vm.runInNewContext(script, context);
  return {elements, video, document, drawn, animationCallbacks, frameCallbacks,
    get attempts() { return attempts; }, get cancelledAnimation() { return cancelledAnimation; }, setClock(value) { clock = value; }};
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('relative assets exist and page does not require root hosting', () => {
  const sources = [...html.matchAll(/(?:src|href)=["']([^"']+)/g)].map(match => match[1]);
  for (const source of sources) {
    assert(source.startsWith('./'), `${source} must be relative`);
    assert(fs.existsSync(path.join(root, source.split('?')[0])), `${source} must exist`);
  }
  assert.match(html, /playsinline loop/);
});

test('renders original RGB colors and brightness characters at 108 columns', async () => {
  const env = environment(); await settle();
  assert.equal(env.elements['sample-canvas'].width, 108);
  assert.deepEqual(env.drawn, [['@','rgb(255,255,255)'],['.','rgb(0,0,0)'],[':','rgb(255,0,0)'],['#','rgb(0,255,0)'],['.','rgb(0,0,255)']]);
  assert.equal(env.video.paused, false);
  assert.equal(env.video.muted, false);
  assert.equal(env.elements['enable-sound'].hidden, true);
  assert.equal(env.elements['source-code'].children.length, script.split('\n').length);
});

test('blocked audio autoplays muted and a user gesture enables sound', async () => {
  const env = environment({blockSound: true, mobile: true}); await settle();
  assert.equal(env.attempts, 2);
  assert.equal(env.video.muted, true);
  assert.equal(env.video.paused, false);
  assert.equal(env.elements['enable-sound'].hidden, false);
  env.video.userGesture = true;
  env.elements['enable-sound'].dispatch('click'); await settle();
  assert.equal(env.video.muted, false);
  assert.equal(env.elements['enable-sound'].hidden, true);
});

test('blocked muted autoplay remains recoverable by a user gesture', async () => {
  const env = environment({blockSound: true, blockMuted: true}); await settle();
  assert.equal(env.video.paused, true);
  assert.equal(env.elements['enable-sound'].hidden, false);
  env.video.userGesture = true;
  env.elements['enable-sound'].dispatch('click'); await settle();
  assert.equal(env.video.paused, false);
  assert.equal(env.video.muted, false);
});

test('media failures expose a retry and reload the video', async () => {
  const env = environment(); await settle();
  env.video.dispatch('error');
  assert.equal(env.elements['media-error'].hidden, false);
  assert.equal(env.elements['retry-video'].hidden, false);
  env.elements['retry-video'].dispatch('click'); await settle();
  assert.equal(env.video.loaded, true);
  assert.equal(env.elements['retry-video'].hidden, true);
});

test('code scrolls at 18px/s and invisible rendering is stopped', async () => {
  const env = environment(); await settle();
  let callback = env.animationCallbacks.shift(); callback(0);
  for (let t = 100; t <= 1000; t += 100) { callback = env.animationCallbacks.shift(); callback(t); }
  assert(Math.abs(env.elements['code-viewport'].scrollTop - 18) < 0.01);
  env.document.hidden = true; env.document.dispatch('visibilitychange');
  assert.equal(env.cancelledAnimation, 0, 'video callback must not cancel an unrelated animation frame');
  const stale = env.frameCallbacks.shift(); stale(1100, {mediaTime: 1});
  assert.equal(env.frameCallbacks.length, 0, 'stale callback does not restart rendering');
  env.document.hidden = false; env.document.dispatch('visibilitychange');
  assert.equal(env.frameCallbacks.length, 1, 'rendering resumes on return');
});

test('older browsers use animation-frame fallback', async () => {
  const env = environment({videoCallback: false}); await settle();
  assert(env.animationCallbacks.length >= 2, 'video and code each schedule animation frames');
  env.document.hidden = true; env.document.dispatch('visibilitychange');
  assert.equal(env.cancelledAnimation, 1);
});

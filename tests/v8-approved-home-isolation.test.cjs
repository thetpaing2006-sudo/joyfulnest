const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'assets/js/v8-approved-home.js'), 'utf8');

function createDom({ href = 'https://joyfulnest.life/', user = null } = {}) {
  const els = new Map();
  const makeEl = (id, hidden = false) => ({
    id,
    hidden,
    dataset: {},
    style: {},
    textContent: '',
    src: '',
    disabled: false,
    removed: false,
    contentWindow: { JoyfulnestApprovedRender() {} },
    remove() { this.removed = true; els.delete('__iframe__'); },
    querySelector: () => null,
    querySelectorAll: () => [],
    setAttribute() {},
    removeAttribute() {},
    addEventListener() {},
    click() {}
  });
  for (const [id, hidden] of [
    ['dashboard', false],
    ['familyHomeContent', false],
    ['familyHomePrivate', false],
    ['familySettingsPage', true],
    ['loginPage', true],
    ['publicContent', true],
    ['familyHomeFinance', true],
    ['familyHomeMembers', false],
    ['familyHomeFeatureArt', false],
    ['familyHomeRooms', false],
    ['familyName', false],
    ['dashboardMemberName', false],
    ['dashboardMemberAvatar', false],
    ['jnHomeHeaderGroup', false]
  ]) {
    els.set(id, makeEl(id, hidden));
  }
  const attrs = new Map();
  const listeners = new Map();
  const doc = {
    documentElement: {
      lang: 'my',
      dataset: { theme: 'dark' },
      setAttribute: (k, v) => attrs.set(k, v),
      removeAttribute: k => attrs.delete(k),
      getAttribute: k => attrs.get(k)
    },
    body: {
      style: { overflow: '' },
      append(node) { if (node.id === 'jn-approved-home') els.set('__iframe__', node); }
    },
    getElementById: id => els.get(id) || null,
    querySelector: () => null,
    createElement: () => makeEl('__new__')
  };
  const win = {
    currentJoyfulnestUser: user,
    JoyfulnestAPI: { request: async () => ({}) },
    JNReleaseHomeStartup() {},
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    fire(ev) {
      for (const fn of listeners.get(ev) || []) fn();
    }
  };
  const ctx = vm.createContext({
    window: win,
    document: doc,
    location: { href, origin: new URL(href).origin },
    URL,
    localStorage: { getItem: () => 'dark' },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    MutationObserver: class { observe() {} },
    queueMicrotask: fn => fn(),
    requestAnimationFrame: fn => fn(),
    setTimeout: () => 1,
    clearTimeout() {},
    AbortSignal: { timeout: () => undefined },
    Intl,
    Date,
    console
  });
  vm.runInContext(src, ctx);
  return { win, doc, els, attrs, iframe: () => els.get('__iframe__') || null };
}

test('V8 Home activates by default on production and local without query flags', () => {
  for (const href of ['https://joyfulnest.life/', 'http://127.0.0.1:8792/', 'http://localhost:8792/']) {
    const d = createDom({ href, user: { id: 'u1', familyId: 'f1', role: 'owner' } });
    assert.ok(d.win.JoyfulnestApprovedHome, href);
  }
  const blocked = createDom({ href: 'https://joyfulnest.life/?jnv8=1', user: { id: 'u1', familyId: 'f1', role: 'owner' } });
  assert.equal(blocked.win.JoyfulnestApprovedHome, undefined);
});

test('parked iframe is preserved within same family/account and disposed on switch, guest, logout, or pagehide', () => {
  const userA = { id: 'u1', familyId: 'fam1', role: 'owner' };
  const d = createDom({ href: 'https://joyfulnest.life/', user: userA });
  d.win.JoyfulnestApprovedHome.receiveHome(userA, { featured: null, activity: [] });
  const firstFrame = d.iframe();
  assert.ok(firstFrame, 'iframe created for authenticated primary member');

  // Navigating away within SAME family/account parks (keeps) the iframe hidden.
  d.els.get('dashboard').hidden = true;
  d.win.JoyfulnestApprovedHome.receiveActivity(userA, []);
  assert.equal(d.iframe(), firstFrame);
  assert.equal(firstFrame.style.visibility, 'hidden');

  // Switching family immediately disposes the parked iframe.
  d.win.currentJoyfulnestUser = { id: 'u1', familyId: 'fam2', role: 'owner' };
  d.win.fire('jn-session-change');
  assert.equal(d.iframe(), null);
  assert.equal(firstFrame.removed, true);

  // Recreate for userB, then test guest role disposal.
  const userB = { id: 'u2', familyId: 'fam2', role: 'parent' };
  d.win.currentJoyfulnestUser = userB;
  d.els.get('dashboard').hidden = false;
  d.win.JoyfulnestApprovedHome.receiveHome(userB, { featured: null, activity: [] });
  const secondFrame = d.iframe();
  assert.ok(secondFrame);
  d.win.currentJoyfulnestUser = { id: 'u2', familyId: 'fam2', role: 'guest' };
  d.win.fire('jn-session-change');
  assert.equal(d.iframe(), null);
  assert.equal(secondFrame.removed, true);

  // Recreate, then verify session expiration disposes iframe.
  d.win.currentJoyfulnestUser = userA;
  d.win.JoyfulnestApprovedHome.receiveHome(userA, { featured: null, activity: [] });
  assert.ok(d.iframe());
  d.win.fire('jn-session-expired');
  assert.equal(d.iframe(), null);
});

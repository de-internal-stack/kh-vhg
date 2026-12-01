/**
 * CSP support for the prototype UI's inline handlers (VULN-07).
 *
 * The legacy UI renders HTML strings with attributes like onclick="startInspection('INS-1')".
 * Production CSP forbids inline script ('unsafe-inline' removed), so the browser ignores them.
 * This module gives them back their behaviour WITHOUT eval: each attribute is parsed with a tiny
 * grammar — a sequence of calls `path(arg, …)` whose arguments are literals, `this…` or `event…` —
 * and executed by a delegated listener.
 *
 * Safety properties (an attacker who manages to inject an attribute gets far less than script):
 *  - only the app functions listed in HANDLER_ALLOWLIST are callable (never natives such as fetch,
 *    eval, open, setTimeout), plus a small allowlist of DOM/event methods;
 *  - no property writes, no operators, no access to __proto__/constructor/prototype.
 *
 * Plain on* attributes are only interpreted when the browser blocks inline handlers, so pages served
 * without the CSP (Vite dev server) keep native behaviour and never run a handler twice.
 * Under the CSP the on* attributes are renamed to data-vhg-on* (legacy CSS/JS selectors match both).
 */

type Lit = { k: 'lit'; v: unknown };
type Ref = { k: 'ref'; root: 'this' | 'event'; path: string[] };
type Arg = Lit | Ref;
interface Call { root: 'window' | 'this' | 'event'; path: string[]; args: Arg[] }

const EVENTS = ['click', 'mousedown', 'change', 'input', 'toggle', 'focus', 'blur', 'submit', 'keydown'] as const;
const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__']);
/** Methods callable on `this` / `event` (receiver path, method). */
const DOM_METHODS = new Set(['stopPropagation', 'preventDefault', 'stopImmediatePropagation', 'focus', 'blur', 'select', 'toggle', 'add', 'remove']);

export class HandlerSyntaxError extends Error {}
/** Under the CSP, on<event> attributes are moved here (see installInlineHandlers). */
export const MOVED_PREFIX = 'data-vhg-';

/** Tokenize + parse. Returns null for an empty handler. */
export function parseHandler(src: string): Call[] {
  let i = 0;
  const n = src.length;
  const ws = () => { while (i < n && /\s/.test(src[i])) i++; };
  const fail = (m: string): never => { throw new HandlerSyntaxError(`${m} at ${i} in: ${src.slice(0, 120)}`); };
  const ident = () => {
    ws();
    const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i));
    if (!m) fail('identifier expected');
    i += m![0].length;
    if (FORBIDDEN.has(m![0])) fail('forbidden name');
    return m![0];
  };
  const path = () => {
    const p = [ident()];
    for (;;) {
      ws();
      if (src[i] !== '.') return p;
      i++;
      p.push(ident());
    }
  };
  const str = (q: string) => {
    i++;
    let out = '';
    while (i < n && src[i] !== q) {
      if (src[i] === '\\') {
        i++;
        const c = src[i++];
        out += c === 'n' ? '\n' : c === 't' ? '\t' : c ?? '';
      } else out += src[i++];
    }
    if (src[i] !== q) fail('unterminated string');
    i++;
    return out;
  };
  const arg = (): Arg => {
    ws();
    const c = src[i];
    if (c === "'" || c === '"') return { k: 'lit', v: str(c) };
    const num = /^-?\d+(?:\.\d+)?/.exec(src.slice(i));
    if (num) { i += num[0].length; return { k: 'lit', v: Number(num[0]) }; }
    const p = path();
    if (p.length === 1 && ['true', 'false', 'null', 'undefined'].includes(p[0])) {
      return { k: 'lit', v: p[0] === 'true' ? true : p[0] === 'false' ? false : p[0] === 'null' ? null : undefined };
    }
    if (p[0] === 'this' || p[0] === 'event') return { k: 'ref', root: p[0], path: p.slice(1) };
    return fail('only literals, this.* or event.* are allowed as arguments');
  };
  const calls: Call[] = [];
  for (;;) {
    ws();
    if (i >= n) break;
    if (src[i] === ';') { i++; continue; }
    const p = path();
    ws();
    if (src[i] !== '(') fail('call expected');
    i++;
    const args: Arg[] = [];
    ws();
    if (src[i] !== ')') {
      for (;;) {
        args.push(arg());
        ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === ')') break;
        fail("',' or ')' expected");
      }
    }
    i++;
    const root = p[0] === 'this' || p[0] === 'event' ? p[0] : 'window';
    calls.push({ root, path: root === 'window' ? p : p.slice(1), args });
  }
  return calls;
}

/**
 * The ONLY app functions callable from markup (VULN-07 re-audit: allowlist, not "anything non-native").
 * Injected markup cannot reach other globals. test/inline-handlers.test.ts scans the UI sources and fails
 * when a handler uses a function missing here — add it deliberately, never destructive admin/debug helpers.
 */
export const HANDLER_ALLOWLIST: ReadonlySet<string> = new Set([
  'addFollower', 'addInspPhotos', 'addItemPhotos', 'addLoadPhotos', 'addNcrPhotos', 'addStagePhotos', 'approveException', 'autoGrow',
  'ccReopen', 'closeCAPAConfirm', 'closeModal', 'closePanel', 'closeSearchSoon', 'createNCRFromItem', 'dashTab', 'delInspPhoto',
  'delItemPhoto', 'delLoadPhoto', 'delNcrPhoto', 'delStagePhoto', 'dfAdd', 'dfCheckBy', 'dfDel', 'dfDelPhoto',
  'dfGo', 'dfPhoto', 'dfSet', 'dfSetDefect', 'doCloseCAPA', 'doLogout', 'doSearch', 'doSubmitInsp',
  'finalizeLoad', 'goHash', 'hideSoon',
  'mSearchOpen',
  'markAllRead', 'navigate', 'openCreateCAPAModal', 'openCreateInsp', 'openCreateInspFromPO', 'cancelCreateInsp',
  'openCreateLoadModal', 'openNotif', 'openReassign', 'openShipException', 'poPick', 'poPickSet', 'printReport', 'quickApprove',
  'rememberOpen', 'renderMore', 'renderPhotos', 'resetInspF', 'saveDraft', 'scrollToSoon', 'selectType', 'setCatTab',
  'setFailDesc', 'setInspF', 'setItemValue', 'setLoadItem', 'openCreatePO', 'addPOLine', 'submitCreatePO', 'setLoadVal', 'setLoadNote', 'setLoadHeader', 'submitLoad', 'approveLoad', 'rejectLoad', 'printLoad', 'setNCRFilter', 'setNote', 'setResult', 'setSev',
  'setStaffF', 'setStage', 'showCAPADetail', 'showInspDetail', 'showLoadDetail', 'showNCRDetail', 'showPODetail', 'showRejectModal',
  'sortStaff', 'startInspection', 'submitCAPACreate', 'submitCreateInsp', 'submitIncomplete', 'jumpToMissing', 'filterLoadPO', 'setPOFilter', 'setPOType', 'searchPOs', 'setListFilter', 'searchList', 'passSection', 'openStaffFromDash', 'submitCreateLoad', 'submitInsp', 'submitReassign', 'submitReject',
  'submitShipException', 'switchInspTab', 'toggleClosest', 'toggleNotif', 'toggleRowOpen', 'toggleSbMini', 'toggleSidePanelFull', 'toggleSidebar',
  'toggleTheme', 'updateNCRStatus', 'vhgLogout', 'vhgOpenSync', 'viewPhoto', 'wwAllPass', 'wwCrit', 'wwPhotos',
]);

/**
 * Pentest PT-01: events that fire WITHOUT a user gesture — `<details open ontoggle>`, `<input autofocus onfocus>`,
 * blur on re-render — could turn injected markup into a click-less action. They may only call these
 * side-effect-free UI helpers (test/inline-handlers.test.ts checks the UI sources stay within this list).
 */
export const PASSIVE_EVENTS: ReadonlySet<string> = new Set(['toggle', 'focus', 'blur']);
export const PASSIVE_ALLOWLIST: ReadonlySet<string> = new Set(['rememberOpen', 'poPick', 'hideSoon', 'doSearch', 'closeSearchSoon']);

/** Never callable from markup, whatever the runtime reports about them. */
const DENY_GLOBALS = new Set(['eval', 'Function', 'setTimeout', 'setInterval', 'queueMicrotask', 'requestAnimationFrame', 'fetch', 'open', 'XMLHttpRequest',
  'importScripts', 'postMessage', 'alert', 'confirm', 'prompt', 'print', 'close', 'stop', 'execScript', 'location', 'document', 'navigator', 'localStorage', 'sessionStorage', 'indexedDB', 'caches']);
const isNative = (f: unknown) => typeof f === 'function' && /\{\s*\[native code\]\s*\}\s*$/.test(Function.prototype.toString.call(f));

function read(base: unknown, path: string[]): unknown {
  let v = base;
  for (const k of path) {
    if (v == null) return undefined;
    v = (v as Record<string, unknown>)[k];
  }
  return v;
}

export function runHandler(calls: Call[], el: Element, ev: Event, win: Record<string, unknown> = window as unknown as Record<string, unknown>) {
  const passive = PASSIVE_EVENTS.has(ev.type);
  for (const c of calls) {
    if (passive && c.root === 'window' && !PASSIVE_ALLOWLIST.has(c.path[c.path.length - 1])) {
      throw new Error(`only passive UI helpers may run on "${ev.type}": ${c.path.join('.')}`);
    }
    const args = c.args.map((a) => (a.k === 'lit' ? a.v : read(a.root === 'this' ? el : ev, a.path)));
    const base = c.root === 'window' ? win : c.root === 'this' ? el : ev;
    const recv = read(base, c.path.slice(0, -1));
    const name = c.path[c.path.length - 1];
    const fn = recv == null ? undefined : (recv as Record<string, unknown>)[name];
    if (typeof fn !== 'function') throw new Error(`not a function: ${c.path.join('.')}`);
    if (c.root === 'window') {
      if (c.path.length !== 1 || !HANDLER_ALLOWLIST.has(name)) throw new Error(`function not allowed from markup: ${c.path.join('.')}`);
      if (isNative(fn) || DENY_GLOBALS.has(name)) throw new Error(`native function not callable from markup: ${name}`);
    } else if (!DOM_METHODS.has(name)) {
      throw new Error(`method not allowed from markup: ${c.root}.${c.path.join('.')}`);
    }
    (fn as (...a: unknown[]) => unknown).apply(recv, args);
  }
}

/** Does the current document execute inline event handlers? (false under our production CSP) */
export function inlineHandlersBlocked(doc: Document = document): boolean {
  const w = doc.defaultView as unknown as Record<string, unknown>;
  const probe = doc.createElement('button');
  w.__vhgInlineProbe = false;
  probe.setAttribute('onclick', 'window.__vhgInlineProbe=true');
  probe.click();
  const ran = w.__vhgInlineProbe === true;
  delete w.__vhgInlineProbe;
  return !ran;
}

/**
 * Delegated listeners: on each event, walk from the target up and run the first element's
 * on<type> attribute (mirrors inline-handler semantics closely enough for the prototype UI:
 * every element with a handler gets it, innermost first, unless stopPropagation is called).
 */
/** `<b onclick="f()">` → `<b data-vhg-onclick="f()">` (attribute names only; values untouched). */
export function renameInlineHandlers(html: string): string {
  return html.replace(/(\s)on(click|mousedown|change|input|toggle|focus|blur|submit|keydown)\s*=/gi, (_m, sp: string, ev: string) => `${sp}${MOVED_PREFIX}on${ev.toLowerCase()}=`);
}

export function installInlineHandlers(doc: Document = document) {
  // data-vhg-on* attributes (index.html, rewritten markup) are always ours to run; plain on* only when the
  // browser blocks inline handlers (production CSP) — the Vite dev server runs those natively.
  // Production build: always interpret (markup is rewritten, so native handlers never run twice) — and skip the
  // probe, which itself logs one CSP violation. Dev server: probe (inline handlers run natively there).
  const blocked = import.meta.env.PROD || inlineHandlersBlocked(doc);
  const cache = new Map<string, Call[]>();
  const compile = (src: string) => {
    let c = cache.get(src);
    if (!c) {
      c = parseHandler(src);
      if (cache.size > 2000) cache.clear();
      cache.set(src, c);
    }
    return c;
  };
  if (blocked) {
    // Chrome logs a CSP violation the moment a blocked on* attribute is PARSED (~230 red lines per session),
    // so rename them in the markup string before the browser sees it.
    const EP = (doc.defaultView as unknown as { Element: typeof Element }).Element.prototype;
    for (const prop of ['innerHTML', 'outerHTML'] as const) {
      const d = Object.getOwnPropertyDescriptor(EP, prop);
      if (d?.set && d.get) {
        const set = d.set;
        Object.defineProperty(EP, prop, { ...d, set(this: Element, v: unknown) { set.call(this, typeof v === 'string' ? renameInlineHandlers(v) : v); } });
      }
    }
    const ins = EP.insertAdjacentHTML;
    EP.insertAdjacentHTML = function (this: Element, pos: InsertPosition, html: string) { return ins.call(this, pos, renameInlineHandlers(String(html))); };
    // Anything set via setAttribute('onclick', …) still works through the delegated listener below.
  }
  for (const type of EVENTS) {
    // focus/blur/toggle do not bubble: capture phase reaches the target first.
    const capture = type === 'focus' || type === 'blur' || type === 'toggle';
    doc.addEventListener(type, (ev) => {
      const attr = 'on' + type;
      const moved = MOVED_PREFIX + attr;
      const has = (el: Element) => el.hasAttribute(moved) || (blocked && el.hasAttribute(attr));
      let node = ev.target as Element | null;
      if (capture) {
        if (node && node.nodeType === 1 && has(node)) exec(node, ev);
        return;
      }
      for (; node && node.nodeType === 1; node = node.parentElement) {
        if (has(node)) {
          exec(node, ev);
          if (ev.cancelBubble) return;
        }
      }
      function exec(el: Element, e: Event) {
        try {
          runHandler(compile(el.getAttribute(moved) ?? (blocked ? el.getAttribute(attr) : null) ?? ''), el, e);
        } catch (err) {
          console.error('[inline-handlers]', err);
        }
      }
    }, { capture });
  }
  return blocked;
}

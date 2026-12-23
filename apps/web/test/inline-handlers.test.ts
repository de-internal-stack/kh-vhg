import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseHandler, runHandler, HandlerSyntaxError } from '../src/core/inline-handlers';

describe('inline handler interpreter (CSP without unsafe-inline)', () => {
  it('parses the call shapes used by the legacy UI', () => {
    expect(parseHandler("closePanel();openCreateInsp('PO-1')")).toHaveLength(2);
    expect(parseHandler("dfSet('INS-1','doc.x',this.value,1)")[0].args).toEqual([
      { k: 'lit', v: 'INS-1' }, { k: 'lit', v: 'doc.x' }, { k: 'ref', root: 'this', path: ['value'] }, { k: 'lit', v: 1 },
    ]);
    expect(parseHandler("event.stopPropagation();showInspDetail('A')")[0]).toMatchObject({ root: 'event', path: ['stopPropagation'] });
    expect(parseHandler("dfSet('a','b',undefined,1)")[0].args[2]).toEqual({ k: 'lit', v: undefined });
    expect(parseHandler("f('it\\'s')")[0].args[0]).toEqual({ k: 'lit', v: "it's" });
  });

  it('rejects anything that is not a plain call', () => {
    for (const src of ["location.hash='x'", 'alert(1)+1', 'f(a)', 'f(1', "f(this['x'])", 'f(()=>1)', 'x.__proto__.y()', 'f(this.constructor)', 'if(x)f()']) {
      expect(() => parseHandler(src), src).toThrow(HandlerSyntaxError);
    }
  });

  it('runs app functions with this/event values', () => {
    const seen: unknown[] = [];
    const win = { viewPhoto: (...a: unknown[]) => seen.push(a), setResult: (...a: unknown[]) => seen.push(a) };
    const el = { value: 'pass', dataset: { u: '/files/x/full' } } as unknown as Element;
    const ev = { type: 'click' } as unknown as Event;
    runHandler(parseHandler("setResult(3,this.value);viewPhoto(this.dataset.u,event.type)"), el, ev, win);
    expect(seen).toEqual([[3, 'pass'], ['/files/x/full', 'click']]);
  });

  it('refuses anything outside the allowlist: natives, unlisted app functions, dotted paths (no script gadgets)', () => {
    const noop = () => 0;
    const win = { fetch, eval: globalThis.eval, open: noop, setTimeout, resetDB: noop, doDangerousAdminThing: noop, __vhg: { pickPhotos: noop } } as unknown as Record<string, unknown>;
    const el = document.createElement('div');
    const ev = new Event('click');
    expect(() => runHandler(parseHandler("fetch('/api/x')"), el, ev, win)).toThrow(/not allowed/);
    expect(() => runHandler(parseHandler("setTimeout('x')"), el, ev, win)).toThrow(/not allowed/);
    expect(() => runHandler(parseHandler('resetDB()'), el, ev, win)).toThrow(/not allowed/);
    expect(() => runHandler(parseHandler('doDangerousAdminThing()'), el, ev, win)).toThrow(/not allowed/);
    expect(() => runHandler(parseHandler('__vhg.pickPhotos()'), el, ev, win)).toThrow(/not allowed/);
    expect(() => runHandler(parseHandler("this.remove()"), el, ev, win)).not.toThrow(); // allowlisted (classList.remove shares the name)
    expect(() => runHandler(parseHandler("this.insertAdjacentHTML('beforeend','<b>')"), el, ev, win)).toThrow(/not allowed/);
  });

  it('pentest PT-01: gesture-less events (toggle/focus/blur) only run passive UI helpers — no click-less approval', () => {
    const seen: string[] = [];
    const win = { approveException: () => seen.push('approve'), quickApprove: () => seen.push('quick'), rememberOpen: () => seen.push('remember') } as unknown as Record<string, unknown>;
    const el = document.createElement('details');
    for (const type of ['toggle', 'focus', 'blur']) {
      expect(() => runHandler(parseHandler("approveException('INS-001')"), el, new Event(type), win), type).toThrow(/passive/);
      expect(() => runHandler(parseHandler("quickApprove('INS-001')"), el, new Event(type), win), type).toThrow(/passive/);
    }
    runHandler(parseHandler("rememberOpen(this,'k')"), el, new Event('toggle'), win);
    runHandler(parseHandler("approveException('INS-001')"), el, new Event('click'), win); // a real click still works
    expect(seen).toEqual(['remember', 'approve']);
  });

  it('renames on* attributes in markup before parsing (no CSP violation logged), values untouched', async () => {
    const { renameInlineHandlers } = await import('../src/core/inline-handlers');
    expect(renameInlineHandlers(`<b class="x" onclick="f('a')" onChange="g()">onclick=</b>`))
      .toBe(`<b class="x" data-vhg-onclick="f('a')" data-vhg-onchange="g()">onclick=</b>`);
  });
  it('every static on*="" handler in the legacy UI and index.html parses', () => {
    const files = ['../public/legacy/app.js', '../index.html'].map((f) => readFileSync(resolve(__dirname, f), 'utf8'));
    const bad: string[] = [];
    for (const s of files) {
      for (const m of s.matchAll(/\bon(?:click|change|input|toggle|focus|blur)="([^"]*)"/g)) {
        // Template placeholders render ids / numbers / runtime-built calls; what they produce at runtime is
        // covered by E2E (the interpreter logs any handler it cannot run). Here: placeholder → 0.
        const src = m[1].replace(/\\'/g, "'").replace(/\$\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g, '0').replace(/\\?'\+[\w.]+\+\\?'/g, '0');
        const calls = src.trim().replace(/;?\s*0$/, ''); // trailing runtime-built call, e.g. "event.stopPropagation();${del(j)}"
        if (!calls || calls === '0') continue;
        try { parseHandler(calls); } catch { bad.push(m[1].slice(0, 100)); }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('PASSIVE_ALLOWLIST covers the UI', () => {
  it('every toggle/focus/blur handler in the UI calls only passive helpers', async () => {
    const { PASSIVE_ALLOWLIST } = await import('../src/core/inline-handlers');
    const bad: string[] = [];
    for (const f of ['../public/legacy/app.js', '../index.html']) {
      const src = readFileSync(resolve(__dirname, f), 'utf8');
      for (const m of src.matchAll(/\bon(?:toggle|focus|blur)="([^"]*)"/g)) {
        for (const part of m[1].split(';')) {
          const fn = /^\s*([A-Za-z_$][\w$]*)\(/.exec(part)?.[1];
          if (fn && !['event', 'this'].includes(fn) && !PASSIVE_ALLOWLIST.has(fn)) bad.push(`${f}: ${m[1]}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('HANDLER_ALLOWLIST covers the UI', () => {
  it('every function used by an inline handler (static or built as a string) is allowlisted', async () => {
    const { HANDLER_ALLOWLIST } = await import('../src/core/inline-handlers');
    const { readdirSync } = await import('node:fs');
    const files = ['../public/legacy/app.js', '../index.html', '../src/main.ts', ...readdirSync(resolve(__dirname, '../src/ui')).map((f) => '../src/ui/' + f)];
    const used = new Set<string>();
    const addChain = (s: string) => {
      for (const part of s.split(';')) {
        const m = /^\s*([A-Za-z_$][\w$]*)\(/.exec(part);
        if (m && !['event', 'this'].includes(m[1])) used.add(m[1]);
      }
    };
    for (const f of files) {
      const src = readFileSync(resolve(__dirname, f), 'utf8');
      for (const m of src.matchAll(/\bon(?:click|change|input|toggle|focus|blur)="([^"]*)"/g)) addChain(m[1].replace(/\$\{[^}]*\}/g, ''));
      // handlers passed around as strings, e.g. row(…,'toggleTheme();renderMore()') or act=`startInspection('…')`
      for (const m of src.matchAll(/(['`])((?:event\.stopPropagation\(\);)?[A-Za-z_$][\w$]*\((?:[^'`\n]|\\')*?\)(?:;[A-Za-z_$][\w$]*\([^'`\n]*?\))*)\1/g)) {
        addChain(m[2].replace(/^event\.stopPropagation\(\);/, ''));
      }
    }
    // Not real handlers: JS keywords caught by the string scan, and a prototype button whose function never existed.
    for (const x of ['var', 'resetDB']) used.delete(x);
    const missing = [...used].filter((n) => !HANDLER_ALLOWLIST.has(n));
    expect(missing).toEqual([]);
  });
});

/**
 * Guard against stored XSS regressions in the prototype UI (QA BUG-01, docs/qa/05_BUG_REPORT.md).
 * Every record field interpolated into an HTML template must go through esc().
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';

const src = readFileSync(resolve(__dirname, '../public/legacy/app.js'), 'utf8');
const SEG = String.raw`[A-Za-z_$][\w$]*(?:\([^()\`{}]*\))?`;
const RAW_FIELD = new RegExp(String.raw`\$\{(${SEG}(?:\.${SEG})*\.[A-Za-z_]\w*)\}`, 'g');
// o.* = mobile list row component whose callers pass pre-escaped HTML; target.* builds a URL, not HTML.
const ALLOWED = /^(o|target)\./;

describe('legacy/app.js HTML escaping', () => {
  it('has no raw ${obj.field} interpolation on HTML-building lines', () => {
    const offenders: string[] = [];
    src.split('\n').forEach((line, i) => {
      if (!line.includes('<')) return;
      for (const m of line.matchAll(RAW_FIELD)) if (!ALLOWED.test(m[1])) offenders.push(`app.js:${i + 1} ${m[0]}`);
    });
    expect(offenders).toEqual([]);
  });

  it('has no raw ${a.b||x} / ${(a.b||x).substring()} / ${a.b.slice()} interpolation on HTML lines', () => {
    const FIELD = String.raw`[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+`;
    const LIT = String.raw`(?:'[^'\`{}]*'|\d+)`;
    const RE = new RegExp(String.raw`\$\{((?:\(${FIELD}\|\|${LIT}\)|${FIELD}(?:\|\|${LIT})?)(?:\.(?:substring|slice|substr|toUpperCase|toLowerCase|trim)\([^()\`{}]*\))*)\}`, 'g');
    const offenders: string[] = [];
    src.split('\n').forEach((line, i) => {
      if (!line.includes('<')) return;
      for (const m of line.matchAll(RE)) {
        if (/^\(?(o|target)\./.test(m[1]) || !/\|\||\.(substring|slice|substr|toUpperCase|toLowerCase|trim)\(/.test(m[1])) continue;
        offenders.push(`app.js:${i + 1} ${m[0]}`);
      }
    });
    expect(offenders).toEqual([]);
  });

  it('pentest PT-01/PT-15: history actions, check results and user org are never interpolated raw', () => {
    const offenders: string[] = [];
    src.split('\n').forEach((line, i) => {
      if (/\$\{u\.org\}/.test(line)) offenders.push(`app.js:${i + 1} \${u.org}`); // built on a non-HTML line, inserted into HTML later
      if (!line.includes('<')) return;
      // ${lbl[e.action]||e.action} — map lookup with a raw record fallback
      for (const m of line.matchAll(/\$\{[\w$]+\[[\w$.]+\]\|\|[\w$]+\.[\w$]+\}/g)) offenders.push(`app.js:${i + 1} ${m[0]}`);
      // ${x.result?…x.result…} / ${v||'none'} inside class="" — result values must go through resCls()/esc()
      for (const cls of line.matchAll(/class="([^"]*)"/g)) {
        for (const m of cls[1].matchAll(/\$\{([^}]*)\}/g)) {
          // a result value used as OUTPUT (not merely compared) must go through resCls()/esc()
          const output = m[1].replace(/[\w$.]+\.result\s*[!=]==?\s*(?:'[^']*'|[\w$.]+)/g, '');
          if (/\.result\b/.test(output) && !/resCls\(|esc\(/.test(m[1])) offenders.push(`app.js:${i + 1} ${m[0]}`);
        }
      }
    });
    expect(offenders).toEqual([]);
  });

  it('approval functions refuse to run for non-approvers, non-submitted forms and one\'s own inspection (PT-01/PT-09)', () => {
    for (const fn of ['function quickApprove(', 'function approveException(']) {
      const body = src.slice(src.indexOf(fn), src.indexOf(fn) + 200);
      expect(body, fn).toContain('approveGuard(ins)');
    }
    const guard = src.slice(src.indexOf('function approveGuard('), src.indexOf('function approveGuard(') + 300);
    expect(guard).toContain("can('approve')");
    expect(guard).toContain("ins.status!=='submitted'");
    expect(guard).toContain('ins.assignedTo===ME.id');
  });

  it('toast() renders text, not HTML (messages may contain URL fragments / user data)', () => {
    const body = src.slice(src.indexOf('function toast('), src.indexOf('function toast(') + 300);
    expect(body).toContain('textContent');
    expect(body).not.toMatch(/innerHTML\s*=.*msg/);
  });
});

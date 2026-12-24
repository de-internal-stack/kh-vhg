// Expression engine: tokenizer → AST → evaluate. Không dùng eval/Function.
export type Node =
  | { t: 'num'; v: number } | { t: 'str'; v: string } | { t: 'bool'; v: boolean }
  | { t: 'ref'; path: string[] }
  | { t: 'un'; op: '-' | '+'; a: Node }
  | { t: 'bin'; op: string; a: Node; b: Node }
  | { t: 'call'; fn: string; args: Node[] };

export class ExprError extends Error {}
const MAX_LEN = 4000, MAX_DEPTH = 60;

type Tok = { k: 'num' | 'str' | 'ref' | 'id' | 'op' | 'end'; v: string };
function lex(src: string): Tok[] {
  if (src.length > MAX_LEN) throw new ExprError('Công thức quá dài');
  const out: Tok[] = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      const m = /^\d*\.?\d+|^\d+\.?/.exec(src.slice(i))!; const full = /^\d+(\.\d+)?|^\.\d+/.exec(src.slice(i)) || m;
      out.push({ k: 'num', v: full[0] }); i += full[0].length; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== c) { if (src[j] === '\\' && j + 1 < src.length) j++; s += src[j++]; }
      if (j >= src.length) throw new ExprError('Thiếu dấu đóng chuỗi');
      out.push({ k: 'str', v: s }); i = j + 1; continue;
    }
    if (c === '{') {
      const j = src.indexOf('}', i); if (j < 0) throw new ExprError('Thiếu dấu } của tham chiếu');
      const v = src.slice(i + 1, j).trim(); if (!v) throw new ExprError('Tham chiếu {} đang trống');
      out.push({ k: 'ref', v }); i = j + 1; continue;
    }
    const two = src.slice(i, i + 2);
    if (['<=', '>=', '<>', '!=', '=='].includes(two)) { out.push({ k: 'op', v: two === '<>' ? '!=' : two === '==' ? '=' : two }); i += 2; continue; }
    if ('+-*/%^(),;=<>&'.includes(c)) { out.push({ k: 'op', v: c === ';' ? ',' : c }); i++; continue; }
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
    if (m) { out.push({ k: 'id', v: m[0].toUpperCase() }); i += m[0].length; continue; }
    throw new ExprError(`Ký tự không hợp lệ: ${c}`);
  }
  out.push({ k: 'end', v: '' }); return out;
}

export function parse(src: string): Node {
  const toks = lex(src); let p = 0, depth = 0;
  const peek = () => toks[p];
  const isOp = (...v: string[]) => peek().k === 'op' && v.includes(peek().v);
  const eat = (v: string) => { if (!isOp(v)) throw new ExprError(`Thiếu "${v}"${peek().k === 'end' ? ' ở cuối công thức' : ` trước "${peek().v}"`}`); p++; };
  const bin = (next: () => Node, ...ops: string[]) => () => { let a = next(); while (isOp(...ops)) { const op = toks[p++].v; a = { t: 'bin', op, a, b: next() }; } return a; };
  const primary = (): Node => {
    const k = toks[p++];
    if (k.k === 'num') return { t: 'num', v: Number(k.v) };
    if (k.k === 'str') return { t: 'str', v: k.v };
    if (k.k === 'ref') return { t: 'ref', path: k.v.split('.').map(s => s.trim()) };
    if (k.k === 'id') {
      if (k.v === 'TRUE' || k.v === 'FALSE') return { t: 'bool', v: k.v === 'TRUE' };
      if (!Object.hasOwn(FUNCS, k.v)) throw new ExprError(`Không có hàm hoặc tên "${k.v}". Trường dữ liệu phải đặt trong { }`);
      eat('('); const args: Node[] = [];
      if (!isOp(')')) { args.push(expr()); while (isOp(',')) { p++; args.push(expr()); } }
      eat(')');
      const f = FUNCS[k.v]; if (args.length < f.min || args.length > f.max) throw new ExprError(`Hàm ${k.v} cần ${f.min === f.max ? f.min : `${f.min}–${f.max === 99 ? 'nhiều' : f.max}`} tham số`);
      return { t: 'call', fn: k.v, args };
    }
    if (k.k === 'op' && k.v === '(') { const e = expr(); eat(')'); return e; }
    throw new ExprError(k.k === 'end' ? 'Công thức chưa hoàn chỉnh' : `Không mong đợi "${k.v}"`);
  };
  const unary = (): Node => { if (isOp('-', '+')) { const op = toks[p++].v as '-'; return { t: 'un', op, a: unary() }; } return primary(); };
  const pow = (): Node => { const a = unary(); if (isOp('^')) { p++; return { t: 'bin', op: '^', a, b: pow() }; } return a; };
  const cmp = bin(bin(bin(bin(pow, '*', '/', '%'), '+', '-'), '&'), '=', '!=', '<', '<=', '>', '>=');
  function expr(): Node { if (++depth > MAX_DEPTH) throw new ExprError('Công thức lồng quá sâu'); const r = cmp(); depth--; return r; }
  const r = expr(); if (peek().k !== 'end') throw new ExprError(`Thừa "${peek().v}"`);
  return r;
}

const cache = new Map<string, Node>();
export function compile(src: string): Node {
  let n = cache.get(src);
  if (!n) { n = parse(src); if (cache.size > 2000) cache.clear(); cache.set(src, n); }
  return n;
}

export const isBlank = (v: any) => v == null || v === '' || (Array.isArray(v) && v.length === 0);
// Làm tròn sai số nhị phân để so dung sai đúng: 12.3 - 12 phải bằng 0.3.
const fix = (n: number) => (Number.isFinite(n) ? Number(n.toPrecision(13)) : null);
export function toNum(v: any): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) return Number(v);
  return null;
}
export function compare(op: string, a: any, b: any): boolean | null {
  if (b === '' && (op === '=' || op === '!=')) return (op === '=') === isBlank(a);
  if (a === '' && (op === '=' || op === '!=')) return (op === '=') === isBlank(b);
  if (isBlank(a) || isBlank(b)) return null;
  const x = toNum(a), y = toNum(b);
  let c: number;
  if (x != null && y != null) c = x === y ? 0 : x < y ? -1 : 1;
  else {
    if (Array.isArray(a) && !Array.isArray(b)) { const has = a.map(String).includes(String(b)); return op === '=' ? has : op === '!=' ? !has : null; }
    const s = String(a), t = String(b);
    if ((x == null) !== (y == null) && op !== '=' && op !== '!=') return null; // so số với chữ: không xác định
    c = s === t ? 0 : s < t ? -1 : 1;
  }
  return op === '=' ? c === 0 : op === '!=' ? c !== 0 : op === '<' ? c < 0 : op === '<=' ? c <= 0 : op === '>' ? c > 0 : c >= 0;
}
export const and3 = (xs: (boolean | null)[]) => (xs.some(x => x === false) ? false : xs.some(x => x == null) ? null : true);
export const or3 = (xs: (boolean | null)[]) => (xs.some(x => x === true) ? true : xs.some(x => x == null) ? null : false);
const truth = (v: any): boolean | null => (isBlank(v) ? null : typeof v === 'boolean' ? v : typeof v === 'number' ? v !== 0 : String(v).toUpperCase() === 'TRUE');

export interface Env { get(path: string[]): any; lookup(catalog: string, v: any): any }
const flat = (xs: any[]): any[] => xs.flatMap(x => (Array.isArray(x) ? flat(x) : [x]));
const nums = (xs: any[]) => flat(xs).map(toNum).filter((x): x is number => x != null);
// Điều kiện của COUNTIF/SUMIF: ">=3", "<>FAIL", hoặc giá trị bằng.
function matcher(c: any): (v: any) => boolean {
  if (typeof c === 'string') { const m = /^(<=|>=|<>|!=|=|<|>)(.*)$/.exec(c.trim()); if (m) { const op = m[1] === '<>' ? '!=' : m[1]; return v => compare(op, v, m[2].trim()) === true; } }
  return v => compare('=', v, c) === true;
}
interface Fn { min: number; max: number; ret: 'number' | 'string' | 'bool' | 'any'; agg?: boolean; f?: (a: any[], env: Env) => any }
export const FUNCS: Record<string, Fn> = {
  SUM: { min: 1, max: 99, ret: 'number', agg: true, f: a => { const n = nums(a); return n.length ? fix(n.reduce((x, y) => x + y, 0)) : null; } },
  AVG: { min: 1, max: 99, ret: 'number', agg: true, f: a => { const n = nums(a); return n.length ? fix(n.reduce((x, y) => x + y, 0) / n.length) : null; } },
  MIN: { min: 1, max: 99, ret: 'number', agg: true, f: a => { const n = nums(a); return n.length ? Math.min(...n) : null; } },
  MAX: { min: 1, max: 99, ret: 'number', agg: true, f: a => { const n = nums(a); return n.length ? Math.max(...n) : null; } },
  COUNT: { min: 1, max: 99, ret: 'number', agg: true, f: a => flat(a).filter(x => !isBlank(x)).length },
  COUNTIF: { min: 2, max: 2, ret: 'number', agg: true, f: ([l, c]) => flat([l]).filter(matcher(c)).length },
  SUMIF: { min: 3, max: 3, ret: 'number', agg: true, f: ([l, c, s]) => { const m = matcher(c), v = Array.isArray(s) ? s : [s]; return fix((Array.isArray(l) ? l : [l]).reduce((x: number, y: any, i: number) => x + (m(y) ? toNum(v[i]) ?? 0 : 0), 0)); } },
  ROUND: { min: 1, max: 2, ret: 'number', f: ([v, d]) => { const n = toNum(v); if (n == null) return null; const k = Math.min(10, Math.max(0, toNum(d) ?? 0)); const s = Math.sign(n) || 1; return s * Number(Math.round(Number(`${Math.abs(n).toFixed(12)}e${k}`)) + `e-${k}`); } },
  ABS: { min: 1, max: 1, ret: 'number', f: ([v]) => { const n = toNum(v); return n == null ? null : Math.abs(n); } },
  SQRT: { min: 1, max: 1, ret: 'number', f: ([v]) => { const n = toNum(v); return n == null || n < 0 ? null : fix(Math.sqrt(n)); } },
  IF: { min: 2, max: 3, ret: 'any' },
  AND: { min: 1, max: 99, ret: 'bool', f: a => and3(flat(a).map(truth)) },
  OR: { min: 1, max: 99, ret: 'bool', f: a => or3(flat(a).map(truth)) },
  NOT: { min: 1, max: 1, ret: 'bool', f: ([v]) => { const t = truth(v); return t == null ? null : !t; } },
  ISBLANK: { min: 1, max: 1, ret: 'bool', f: ([v]) => isBlank(v) },
  COALESCE: { min: 1, max: 99, ret: 'any', f: a => a.find(x => !isBlank(x)) ?? null },
  CONCAT: { min: 1, max: 99, ret: 'string', f: a => flat(a).filter(x => !isBlank(x)).join('') },
  LOOKUP: { min: 2, max: 2, ret: 'any', f: ([v, c], env) => (isBlank(v) ? null : env.lookup(String(c), v)) },
};

export function evaluate(n: Node, env: Env): any {
  switch (n.t) {
    case 'num': case 'str': case 'bool': return n.v;
    case 'ref': return env.get(n.path) ?? null;
    case 'un': { const v = toNum(evaluate(n.a, env)); return v == null ? null : n.op === '-' ? -v : v; }
    case 'bin': {
      const a = evaluate(n.a, env), b = evaluate(n.b, env);
      if (n.op === '&') return isBlank(a) && isBlank(b) ? null : `${a ?? ''}${b ?? ''}`;
      if (['=', '!=', '<', '<=', '>', '>='].includes(n.op)) return compare(n.op, a, b);
      const x = toNum(a), y = toNum(b); if (x == null || y == null) return null;
      switch (n.op) {
        case '+': return fix(x + y); case '-': return fix(x - y); case '*': return fix(x * y);
        case '/': return y === 0 ? null : fix(x / y); case '%': return y === 0 ? null : fix(x % y);
        default: return fix(Math.pow(x, y));
      }
    }
    case 'call': {
      if (n.fn === 'IF') { const c = truth(evaluate(n.args[0], env)); return c == null ? null : c ? evaluate(n.args[1], env) : n.args[2] ? evaluate(n.args[2], env) : null; }
      return FUNCS[n.fn].f!(n.args.map(a => evaluate(a, env)), env);
    }
  }
}
export function refsOf(n: Node, out: string[][] = []): string[][] {
  if (n.t === 'ref') out.push(n.path);
  else if (n.t === 'un') refsOf(n.a, out);
  else if (n.t === 'bin') { refsOf(n.a, out); refsOf(n.b, out); }
  else if (n.t === 'call') n.args.forEach(a => refsOf(a, out));
  return out;
}

export type VType = 'number' | 'string' | 'bool' | 'any' | 'list';
// Kiểm tra kiểu tĩnh: báo lỗi khi cộng/trừ chữ, hoặc dùng cả cột ở chỗ cần một giá trị.
export function typeCheck(n: Node, typeOf: (p: string[]) => VType, errs: string[], inAgg = false): VType {
  switch (n.t) {
    case 'num': return 'number'; case 'str': return 'string'; case 'bool': return 'bool';
    case 'ref': { const t = typeOf(n.path); if (t === 'list' && !inAgg) errs.push(`{${n.path.join('.')}} là cả cột, cần đặt trong hàm tổng hợp như SUM, AVG, COUNTIF`); return t; }
    case 'un': { const t = typeCheck(n.a, typeOf, errs); if (t === 'string') errs.push('Dấu trừ chỉ dùng cho số'); return 'number'; }
    case 'bin': {
      const a = typeCheck(n.a, typeOf, errs), b = typeCheck(n.b, typeOf, errs);
      if (n.op === '&') return 'string';
      if (['=', '!=', '<', '<=', '>', '>='].includes(n.op)) {
        const mixed = (a === 'number' && b === 'string' && !(n.b.t === 'str' && n.b.v === '')) || (a === 'string' && b === 'number');
        if (mixed) errs.push(`So sánh số với chữ ở phép "${n.op}"`);
        return 'bool';
      }
      if (a === 'string' || b === 'string') errs.push(`Phép "${n.op}" chỉ dùng cho số`);
      return 'number';
    }
    case 'call': {
      const f = FUNCS[n.fn]; const ts = n.args.map(a => typeCheck(a, typeOf, errs, !!f.agg));
      if (['ROUND', 'ABS', 'SQRT'].includes(n.fn) && ts[0] === 'string') errs.push(`Hàm ${n.fn} cần giá trị số`);
      if (n.fn === 'IF') { const [x, y] = [ts[1], ts[2]]; return !y || x === y ? x : 'any'; }
      return f.ret;
    }
  }
}
export const mapRefs = (src: string, fn: (path: string) => string) => src.replace(/\{([^}]*)\}/g, (_, p) => `{${fn(p.trim())}}`);

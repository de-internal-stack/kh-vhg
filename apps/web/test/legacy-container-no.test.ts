import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';

const src = readFileSync(resolve(__dirname, '../public/legacy/app.js'), 'utf8');
const pick = (name: string) => {
  const i = src.indexOf(`function ${name}(v)`);
  if (i < 0) throw new Error('missing ' + name);
  const oneLine = src.slice(i, src.indexOf(String.fromCharCode(10), i));
  if (oneLine.trimEnd().endsWith('}')) return oneLine;
  return src.slice(i, src.indexOf(String.fromCharCode(10) + '}', i) + 2);
};
// eslint-disable-next-line no-new-func
const lib = new Function(`${pick('normContainerNo')}\n${pick('isValidISO6346')}\nreturn {normContainerNo,isValidISO6346};`)() as {
  normContainerNo: (v: string) => string; isValidISO6346: (v: string) => boolean;
};

describe('container number (ISO 6346)', () => {
  it('normalises spaces/case', () => {
    expect(lib.normContainerNo(' csqu 305438-3 ')).toBe('CSQU3054383');
  });
  it('accepts valid check digits', () => {
    for (const n of ['CSQU3054383', 'csqu 305438 3']) expect(lib.isValidISO6346(n)).toBe(true);
  });
  it('rejects bad check digit / format', () => {
    expect(lib.isValidISO6346('CSQU3054384')).toBe(false);
    expect(lib.isValidISO6346('CSQ3054383')).toBe(false);
    expect(lib.isValidISO6346('')).toBe(false);
  });
});

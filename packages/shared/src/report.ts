import type { Component, Context, Definition, ReportBlock, ReportLayout, Answers, RowValue } from './types.ts';
import { indexForm, isGrid, isInput, isPhoto, optionsOf, CONTEXT_FIELDS, walk } from './schema.ts';
import { isBlank, toNum } from './expr.ts';
import { interpolate, makeEnv, collectMedia } from './evaluate.ts';

export interface ReportData {
  def: Definition; values: Answers; ctx: Context;
  meta: { code: string; status: string; result: string | null; templateName: string; templateCode: string; templateVersion: number; submittedAt?: string | null; approvedAt?: string | null; draft: boolean };
  company: { name: string; nameEn: string; address?: string; logo?: string };
  approvals: { level: string; name: string; action: string; at: string; note?: string }[];
  ncrs: { code: string; title: string; severity: string; status: string; description: string }[];
  img: (id: string) => string | null;
}
export const esc = (s: any) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** Ngày giờ kiểu Việt Nam; mốc thời gian UTC (có Z) đổi sang giờ Việt Nam (UTC+7), giá trị người dùng nhập giữ nguyên. */
export const VN = (s: string) => { if (/T.*Z$/.test(s)) s = new Date(Date.parse(s) + 7 * 3600e3).toISOString(); const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d:\d\d))?/.exec(s); return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] ? ` ${m[4]}` : ''}` : s; };
export function formatValue(c: Component | undefined, v: any, ctx?: Context): string {
  if (isBlank(v)) return '';
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  if (c) {
    if (isPhoto(c)) return Array.isArray(v) ? `${v.length} ảnh` : '';
    if (c.type === 'signature') return v?.name ?? '';
    if (['date', 'datetime'].includes(c.type)) return VN(String(v));
    const opts = c.catalog && !c.options?.length ? ctx?.catalogs[c.catalog] ?? [] : optionsOf(c);
    if (opts.length) { const f = (x: any) => opts.find(o => o.value === String(x))?.label ?? String(x); return Array.isArray(v) ? v.map(f).join(', ') : f(v); }
    const n = toNum(v); if (n != null && typeof v === 'number') return n.toLocaleString('vi-VN', { minimumFractionDigits: c.decimals ?? 0, maximumFractionDigits: c.decimals ?? 6 });
  }
  if (Array.isArray(v)) return v.map(x => String(x)).join(', ');
  return typeof v === 'string' && /^\d{4}-\d\d-\d\d($|T)/.test(v) ? VN(v) : typeof v === 'number' ? v.toLocaleString('vi-VN', { maximumFractionDigits: 6 }) : String(v);
}
export const toneOf = (c: Component | undefined, v: any) => (c ? optionsOf(c).find(o => o.value === String(v))?.tone : undefined) ?? ({ PASS: 'ok', FAIL: 'bad', HOLD: 'warn' } as any)[String(v)];
export const refLabel = (def: Definition, ref: string) => CONTEXT_FIELDS.find(c => c.ref === ref)?.label ?? indexForm(def.form).fields.get(ref)?.comp.label ?? ref;
export function refValue(d: ReportData, ref: string): string {
  if (ref.includes('.')) return formatValue(undefined, makeEnv(d.values, d.ctx).get(ref.split('.')));
  return formatValue(indexForm(d.def.form).fields.get(ref)?.comp, d.values[ref], d.ctx);
}
/** Giá trị kèm đơn vị, dùng cho ô bảng thông tin. */
export const refWithUnit = (d: ReportData, ref: string) => { const v = refValue(d, ref), u = indexForm(d.def.form).fields.get(ref)?.comp.unit; return v && u ? `${v} ${u}` : v; };
export function tableModel(d: ReportData, b: ReportBlock) {
  const t = indexForm(d.def.form).fields.get(b.table)?.comp; if (!t || !isGrid(t)) return null;
  const want: { col: string; label?: string; width?: number }[] = b.columns?.length ? b.columns : (t.columns ?? []).filter(c => !c.internal).map(c => ({ col: c.id }));
  const cols = want.map(w => ({ w, c: t.columns?.find(c => c.id === w.col) })).filter((x): x is { w: any; c: Component } => !!x.c);
  const rows = (d.values[t.id] ?? []) as RowValue[];
  const totals = cols.map(({ c }) => { const k = t.totals?.[c.id]; if (!k) return ''; const n = rows.map(r => toNum(r[c.id])).filter((x): x is number => x != null); if (k === 'count') return String(rows.filter(r => !isBlank(r[c.id])).length); if (!n.length) return ''; const v = k === 'sum' ? n.reduce((a, x) => a + x, 0) : k === 'avg' ? n.reduce((a, x) => a + x, 0) / n.length : k === 'min' ? Math.min(...n) : Math.max(...n); return formatValue({ ...c, options: undefined }, Number(v.toFixed(c.decimals ?? 3)), d.ctx); });
  return { t, cols, rows, totals: totals.some(Boolean) ? totals : null };
}

function block(b: ReportBlock, d: ReportData): string {
  const env = makeEnv(d.values, d.ctx); const ix = indexForm(d.def.form);
  const text = (s: string) => esc(interpolateReport(s, d)).replace(/\n/g, '<br>');
  const style = `text-align:${['left', 'center', 'right'].includes(b.align) ? b.align : 'left'};font-size:${Math.min(40, Math.max(6, Number(b.size) || 10))}pt;${b.bold ? 'font-weight:700;' : ''}`;
  const imgs = (ids: { id: string; caption?: string }[], h: number) => ids.map(p => { const u = d.img(p.id); return u ? `<img src="${esc(u)}" style="height:${h}mm" alt="">` : '<span class="noimg">[thiếu ảnh]</span>'; }).join('');
  switch (b.type) {
    case 'logo': return `<div class="lg">${d.company.logo ? `<img src="${esc(d.company.logo)}" style="height:${Math.min(40, Number(b.height) || 12)}mm">` : ''}<div><b>${esc(d.company.nameEn)}</b><br>${esc(d.company.name)}${b.showAddress && d.company.address ? `<br>${esc(d.company.address)}` : ''}</div>${b.right ? `<div class="r">${text(b.right)}</div>` : ''}</div>`;
    case 'text': return `<div class="tx" style="${style}">${text(b.text ?? '')}</div>`;
    case 'divider': return '<hr>'; case 'spacer': return `<div style="height:${Math.min(100, Number(b.height) || 4)}mm"></div>`; case 'pageBreak': return '<div class="pb"></div>';
    case 'fields': {
      const n = Math.min(4, Math.max(1, Number(b.cols) || 2)), items: any[] = b.items ?? []; let h = '';
      for (let i = 0; i < items.length; i += n) h += `<tr>${Array.from({ length: n }, (_, k) => { const it = items[i + k]; return it ? `<th>${esc(it.label || refLabel(d.def, it.ref))}</th><td>${esc(refWithUnit(d, it.ref)).replace(/\n/g, '<br>')}</td>` : '<th></th><td></td>'; }).join('')}</tr>`;
      return `${b.title ? `<h3>${text(b.title)}</h3>` : ''}<table class="kv c${n}"><tbody>${h}</tbody></table>`;
    }
    case 'table': {
      const m = tableModel(d, b); if (!m) return ''; const sum = m.cols.reduce((a, x) => a + (Number(x.w.width) || 1), 0);
      const cell = (c: Component, v: any) => (isPhoto(c) ? imgs(v ?? [], Math.min(60, Number(b.photoHeight) || 14)) : c.type === 'signature' ? (v?.id ? imgs([v], 10) : '') : (() => { const t = toneOf(c, v); return `<span${t ? ` class="t-${t}"` : ''}>${esc(formatValue(c, v, d.ctx)).replace(/\n/g, '<br>')}</span>`; })());
      const num = (c: Component, v: any) => (typeof v === 'number' && !toneOf(c, v) ? ' class="n"' : '');
      return `${b.title !== '' ? `<h3>${text(b.title ?? m.t.label)}</h3>` : ''}<table class="gt${b.repeatHeader === false ? ' nr' : ''}${m.cols.length > 12 ? ' gd' : ''}"><colgroup>${b.showIndex === false ? '' : '<col style="width:7mm">'}${m.cols.map(x => `<col style="width:${((Number(x.w.width) || 1) / sum) * 100}%">`).join('')}</colgroup><thead><tr>${b.showIndex === false ? '' : '<th>#</th>'}${m.cols.map(x => `<th>${esc(x.w.label || x.c.label)}${x.c.unit ? ` (${esc(x.c.unit)})` : ''}</th>`).join('')}</tr></thead><tbody>${m.rows.map((r, i) => `<tr>${b.showIndex === false ? '' : `<td class="n">${i + 1}</td>`}${m.cols.map(x => `<td${num(x.c, r[x.c.id])}>${cell(x.c, r[x.c.id])}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${m.cols.length + 1}" class="em">Không có dữ liệu</td></tr>`}${m.totals ? `<tr class="tt">${b.showIndex === false ? '' : '<td></td>'}${m.totals.map((t, i) => `<td class="${t ? 'n' : ''}">${t || (i === 0 ? 'Tổng' : '')}</td>`).join('')}</tr>` : ''}</tbody></table>`;
    }
    case 'photos': {
      const src: string[] = b.sources ?? []; const all = collectMedia(d.def, d.values).filter(m => !m.signature && (!src.length || src.includes(m.field) || src.includes(`${m.field}.${m.col}`)));
      if (!all.length) return b.hideEmpty === false ? `<h3>${text(b.title ?? 'Hình ảnh')}</h3><p class="em">Không có ảnh</p>` : '';
      const per = Math.min(6, Math.max(1, Number(b.perRow) || 3));
      return `<h3>${text(b.title ?? 'Hình ảnh')}</h3><div class="ph" style="grid-template-columns:repeat(${per},1fr)">${all.map(p => { const u = d.img(p.id); return `<figure>${u ? `<img src="${esc(u)}" style="height:${Math.min(200, Number(b.height) || 45)}mm">` : '<div class="noimg">[thiếu ảnh]</div>'}${b.captions === false ? '' : `<figcaption>${esc(p.label)}${p.caption ? ` – ${esc(p.caption)}` : ''}</figcaption>`}</figure>`; }).join('')}</div>`;
    }
    case 'conclusion': { const c = ix.fields.get(b.ref)?.comp ?? ix.order.find(x => x.type === 'conclusion'); const v = c ? d.values[c.id] : d.meta.result; return `<div class="cc"><span>${text(b.title ?? 'KẾT LUẬN / CONCLUSION')}</span><b class="t-${toneOf(c, v) ?? 'neutral'}">${esc(formatValue(c, v, d.ctx) || 'Chưa kết luận')}</b></div>`; }
    case 'signatures': return `<table class="sg"><tr>${(b.items ?? []).map((s: any) => {
      let name = '', img = '', at = '';
      if (s.source === 'inspector') { name = d.ctx.user.name ?? ''; at = d.meta.submittedAt ?? ''; }
      else if (s.source === 'approver') { const a = d.approvals.filter(x => ['approve', 'exception'].includes(x.action)).at(-1); name = a?.name ?? ''; at = a?.at ?? ''; }
      else if (s.source && s.source !== 'blank') { const v = env.get([s.source]); if (v?.id) { name = v.name; at = v.at; img = imgs([v], 16); } }
      return `<td><b>${text(s.title ?? '')}</b><div class="sgi">${img}</div>${esc(name)}${at ? `<br><small>${esc(VN(at))}</small>` : ''}</td>`;
    }).join('')}</tr></table>`;
    case 'ncr': return d.ncrs.length ? `<h3>${text(b.title ?? 'Vấn đề phát sinh / NCR')}</h3><table class="gt"><thead><tr><th>Mã</th><th>Nội dung</th><th>Mức độ</th><th>Trạng thái</th></tr></thead><tbody>${d.ncrs.map(n => `<tr><td>${esc(n.code)}</td><td>${esc(n.title)}${n.description ? `<br>${esc(n.description)}` : ''}</td><td>${esc(SEV[n.severity] ?? n.severity)}</td><td>${esc(NST[n.status] ?? n.status)}</td></tr>`).join('')}</tbody></table>` : '';
    case 'approvals': return d.approvals.length ? `<h3>${text(b.title ?? 'Lịch sử duyệt')}</h3><table class="gt"><thead><tr><th>Bước</th><th>Người thực hiện</th><th>Hành động</th><th>Thời gian</th><th>Ghi chú</th></tr></thead><tbody>${d.approvals.map(a => `<tr><td>${esc(a.level)}</td><td>${esc(a.name)}</td><td>${esc(ACT[a.action] ?? a.action)}</td><td>${esc(VN(a.at))}</td><td>${esc(a.note)}</td></tr>`).join('')}</tbody></table>` : '';
  }
  return '';
}
export const SEV: Record<string, string> = { critical: 'Nghiêm trọng', major: 'Lớn', minor: 'Nhỏ' };
export const NST: Record<string, string> = { open: 'Đang mở', 'in-progress': 'Đang xử lý', closed: 'Đã đóng' };
export const ACT: Record<string, string> = { submit: 'Nộp phiếu', approve: 'Duyệt', exception: 'Duyệt ngoại lệ', return: 'Trả lại', assign: 'Giao việc', reassign: 'Giao lại' };
function interpolateReport(s: string, d: ReportData) {
  const m: Record<string, any> = { 'report.code': d.meta.code, 'report.template': d.meta.templateName, 'report.templateCode': d.meta.templateCode, 'report.version': d.meta.templateVersion, 'report.submittedAt': VN(d.meta.submittedAt ?? ''), 'report.approvedAt': VN(d.meta.approvedAt ?? '') };
  return s.replace(/\{([^}]+)\}/g, (all, p) => { const k = p.trim(); return k === 'page' || k === 'pages' ? all : k in m ? String(m[k] ?? '') : refValue(d, k); });
}
export const REPORT_CSS = `*{box-sizing:border-box}body{font:9.5pt/1.35 "Segoe UI",Arial,"Noto Sans","Noto Sans SC","Microsoft YaHei",sans-serif;color:#111;margin:0;padding-right:.4mm}
h3{font-size:10.5pt;margin:4mm 0 1.5mm;padding:1mm 2mm;background:#e6f0ee;break-after:avoid}table{width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:2mm}th,td{border:.3mm solid #777;padding:1mm 1.5mm;vertical-align:top;overflow-wrap:anywhere;text-align:left}
thead{display:table-header-group}.nr thead{display:table-row-group}tr{break-inside:avoid}.gt{font-size:8.5pt}.gt th{background:#f0f2f1;font-weight:600}.gd{font-size:7pt}.gd th,.gd td{padding:.8mm .6mm}.kv th{width:16%;background:#f7f8f8;font-weight:600}.kv.c1 th{width:26%}.kv.c3 th,.kv.c4 th{width:11%}td.n{text-align:right}td.em,.em{text-align:center;color:#666}.tt td{font-weight:700;background:#f7f8f8}
.t-ok{color:#126b33;font-weight:600}.t-bad{color:#b3221d;font-weight:600}.t-warn{color:#9a4507;font-weight:600}hr{border:0;border-top:.4mm solid #0b7a6d;margin:2mm 0}.tx{margin:1mm 0}.pb{break-after:page}
.lg{display:flex;gap:4mm;align-items:center;margin-bottom:1mm}.lg img{width:auto}.lg .r{margin-left:auto;text-align:right}.ph{display:grid;gap:2.5mm}.ph figure{margin:0;border:.3mm solid #999;padding:1mm;break-inside:avoid}.ph img{width:100%;object-fit:contain;display:block}.ph figcaption{font-size:8pt;text-align:center;padding-top:1mm}
.gt img{margin:.5mm;max-width:100%;object-fit:contain}.noimg{color:#b3221d;font-size:8pt}.cc{display:flex;gap:4mm;align-items:center;justify-content:center;border:.5mm solid #111;padding:2.5mm;margin:3mm 0;font-size:12pt;break-inside:avoid;break-after:avoid}.sg{break-inside:avoid;margin-top:4mm}.sg td{border:0;text-align:center}.sgi{height:18mm;display:flex;align-items:center;justify-content:center}
.wm{position:fixed;top:45%;left:0;right:0;text-align:center;font-size:60pt;color:rgba(173,43,39,.12);transform:rotate(-25deg);font-weight:800}`;
const running = (bs: ReportBlock[], d: ReportData) => bs.map(b => block(b, d)).join('').replace(/\{page\}/g, '<span class="pageNumber"></span>').replace(/\{pages\}/g, '<span class="totalPages"></span>');
export function renderReport(layout: ReportLayout, d: ReportData) {
  const css = REPORT_CSS; const wm = d.meta.draft ? '<div class="wm">BẢN NHÁP</div>' : '';
  const body = layout.body.map(b => block(b, d)).join('');
  const wrap = (h: string) => `<div style="font-size:8pt;width:100%;padding:0 ${layout.page.margin}mm;-webkit-print-color-adjust:exact"><style>${css} body{font-size:8pt}</style>${h}</div>`;
  const header = running(layout.header, d), footer = running(layout.footer, d);
  return { html: `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(d.meta.code)}</title><style>${css}</style></head><body>${wm}${body}</body></html>`, header: wrap(header), footer: wrap(footer), plainHeader: header, plainFooter: footer };
}
/** Bản xem trước trên trình duyệt: một trang giấy, đầu/chân trang đặt ở trên/dưới. */
export function renderPreview(layout: ReportLayout, d: ReportData) {
  const r = renderReport(layout, d); const [w, h] = layout.page.size === 'A3' ? [297, 420] : [210, 297]; const [pw, ph] = layout.page.orientation === 'landscape' ? [h, w] : [w, h];
  return r.html.replace('</style></head><body>', `html{background:#d9dedc}body{width:${pw}mm;min-height:${ph}mm;margin:6mm auto;background:#fff;padding:${layout.page.margin}mm;box-shadow:0 2px 12px #0003}.rh{border-bottom:.2mm dashed #aaa;margin-bottom:3mm}.rf{border-top:.2mm dashed #aaa;margin-top:6mm}</style></head><body><div class="rh">${r.plainHeader.replace(/<span class="(pageNumber|totalPages)"><\/span>/g, '1')}</div>`).replace('</body>', `<div class="rf">${r.plainFooter.replace(/<span class="(pageNumber|totalPages)"><\/span>/g, '1')}</div></body>`);
}
/** Bố cục mặc định sinh từ biểu mẫu; người dùng chỉnh tiếp trong Report Builder. */
export function autoLayout(def: Definition, title: string, docCode: string): ReportLayout {
  const body: ReportBlock[] = [{ id: 'b_title', type: 'text', text: title, align: 'center', size: 14, bold: true }, { id: 'b_no', type: 'text', text: 'Phiếu: {report.code} · PO {po.allCodes}', align: 'center', size: 9 }]; let n = 0, buf: any[] = [], head = '';
  const flush = () => { if (buf.length) body.push({ id: `b_f${n++}`, type: 'fields', title: head, cols: 2, items: buf }); buf = []; head = ''; };
  walk(def.form.components, c => {
    if (c.type === 'section' || c.type === 'tab' || (c.type === 'group' && c.label)) { flush(); head = c.label; }
    else if (isGrid(c)) { flush(); const cols = (c.columns ?? []).filter(x => !isPhoto(x) && !x.internal); body.push({ id: `b_t${n++}`, type: 'table', table: c.id, title: c.label, repeatHeader: true, columns: cols.map(x => ({ col: x.id, label: '', width: ['text', 'textarea'].includes(x.type) ? 2.2 : ['date', 'datetime'].includes(x.type) ? 1.5 : 1 })) }); }
    else if (isInput(c) && !isPhoto(c) && !['signature', 'conclusion'].includes(c.type)) buf.push({ ref: c.id, label: '' });
  });
  flush();
  const sigs: any[] = []; walk(def.form.components, c => { if (c.type === 'signature') sigs.push({ title: c.label, source: c.id }); });
  body.push({ id: 'b_ph', type: 'photos', title: 'HÌNH ẢNH / PHOTOS', sources: [], perRow: 3, height: 45, captions: true }, { id: 'b_ncr', type: 'ncr' }, { id: 'b_cc', type: 'conclusion', title: 'KẾT LUẬN / CONCLUSION' }, { id: 'b_sg', type: 'signatures', items: sigs.length ? [...sigs, { title: 'QA Lead / Trưởng QA-QC', source: 'approver' }] : [{ title: 'QC Inspector', source: 'inspector' }, { title: 'QA Lead / Trưởng QA-QC', source: 'approver' }, { title: 'Factory / Nhà máy', source: 'blank' }] });
  return { page: { size: 'A4', orientation: 'portrait', margin: 12 }, header: [{ id: 'h_lg', type: 'logo', height: 10, right: `Số hiệu: ${docCode}\nPhiên bản mẫu: {report.version}` }], body, footer: [{ id: 'f_tx', type: 'text', text: '{report.code} · Trang {page}/{pages}', align: 'center', size: 8 }] };
}
export function validateLayout(l: ReportLayout, def: Definition): string[] {
  const ix = indexForm(def.form), out: string[] = [], ctx = new Set(CONTEXT_FIELDS.map(c => c.ref));
  if (!l?.page || !['A4', 'A3'].includes(l.page.size) || !['portrait', 'landscape'].includes(l.page.orientation) || !(l.page.margin >= 5 && l.page.margin <= 40)) return ['Khổ giấy hoặc lề không hợp lệ (lề 5–40 mm)'];
  if (![l.header, l.body, l.footer].every(Array.isArray)) return ['Bố cục không hợp lệ'];
  if (!l.body.length) out.push('Báo cáo chưa có nội dung');
  const okRef = (r: string) => ctx.has(r) || ix.fields.has(r);
  [...l.header, ...l.body, ...l.footer].forEach((b, i) => {
    const w = `Khối ${i + 1} (${b.type})`;
    if (b.type === 'fields') { if (!b.items?.length) out.push(`${w}: chưa chọn trường`); b.items?.forEach((x: any) => { if (!okRef(x.ref)) out.push(`${w}: trường không còn tồn tại`); }); }
    if (b.type === 'table') { const t = ix.fields.get(b.table)?.comp; if (!t?.columns) out.push(`${w}: chưa chọn bảng hoặc bảng không còn`); else b.columns?.forEach((x: any) => { if (!t.columns!.some(c => c.id === x.col)) out.push(`${w}: cột không còn tồn tại`); }); }
    if (b.type === 'signatures') { if (!b.items?.length) out.push(`${w}: chưa có ô chữ ký`); b.items?.forEach((s: any) => { if (s.source && !['inspector', 'approver', 'blank'].includes(s.source) && !ix.fields.has(s.source)) out.push(`${w}: trường chữ ký không còn`); }); }
    if (b.type === 'photos') b.sources?.forEach((s: string) => { if (!ix.fields.has(s.split('.')[0])) out.push(`${w}: nguồn ảnh không còn`); });
    if (b.type === 'text') for (const m of String(b.text ?? '').matchAll(/\{([^}]+)\}/g)) { const k = m[1].trim(); if (!okRef(k) && !/^(page|pages|report\.\w+)$/.test(k)) out.push(`${w}: không tìm thấy {${k}}`); }
  });
  return out;
}

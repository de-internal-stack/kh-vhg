// Report Renderer phía server: PDF qua Chromium, Excel qua exceljs, cùng một layout.
import puppeteer, { type Browser } from 'puppeteer-core';
import ExcelJS from 'exceljs';
import { existsSync } from 'node:fs';
import { evaluateForm, formatValue, renderReport, stripForRole, tableModel, refLabel, refValue, refWithUnit, VN, toneOf, isPhoto, indexForm, collectMedia, type ReportData, type ReportLayout } from '@vhg/shared';
import { one, rows, type Q } from './db.ts';
import { media } from './media.ts';
import { approvals, company, ncrsOf, reportsFor, versionDef } from './domain.ts';
import { HttpError, notFound, type User } from './lib.ts';

const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome'].find(p => p && existsSync(p));
let browser: Promise<Browser> | null = null; let active = 0; const waiting: (() => void)[] = [];
export async function closeBrowser() { const b = browser; browser = null; if (b) await (await b).close().catch(() => {}); }
async function getBrowser() {
  if (!CHROME) throw new HttpError(503, 'Máy chủ chưa có Chrome/Edge để xuất PDF (đặt CHROME_PATH)');
  if (!browser) { browser = puppeteer.launch({ executablePath: CHROME, headless: true, args: process.env.CHROME_NO_SANDBOX === '1' ? ['--no-sandbox'] : [] }); browser.then(b => b.on('disconnected', () => { browser = null; }), () => { browser = null; }); }
  return browser;
}
export async function toPdf(layout: ReportLayout, d: ReportData): Promise<Buffer> {
  if (active >= 3) await new Promise<void>(r => waiting.push(r)); active++;
  try {
    const page = await (await getBrowser()).newPage();
    try {
      await page.setJavaScriptEnabled(false); await page.setRequestInterception(true);
      page.on('request', r => (/^(data:|about:)/.test(r.url()) ? r.continue() : r.abort())); // không cho báo cáo gọi mạng
      const r = renderReport(layout, d); await page.setContent(r.html, { waitUntil: 'load', timeout: 60000 }); const m = layout.page.margin;
      const hh = layout.header.length ? 8 + layout.header.reduce((a, b) => a + (b.type === 'logo' ? Math.max(12, (Number(b.height) || 12) + 2) : 6), 0) : m, fh = layout.footer.length ? 6 + layout.footer.length * 6 : m;
      return Buffer.from(await page.pdf({ format: layout.page.size, landscape: layout.page.orientation === 'landscape', printBackground: true, displayHeaderFooter: !!(layout.header.length || layout.footer.length), headerTemplate: r.header, footerTemplate: r.footer, margin: { top: `${Math.max(m, hh)}mm`, bottom: `${Math.max(m, fh)}mm`, left: `${m}mm`, right: `${m}mm` }, timeout: 60000 }));
    } finally { await page.close().catch(() => {}); }
  } finally { active--; waiting.shift()?.(); }
}

export async function reportData(q: Q, u: User, i: any, wanted?: string | null): Promise<{ data: ReportData; layout: ReportLayout; name: string }> {
  const def = await versionDef(q, i.template_version_id);
  const snap = i.status === 'approved' ? await one(q, "select payload from inspection_snapshots where inspection_id=$1 and kind='approve' order by seq desc limit 1", [i.id]) : i.status === 'submitted' ? await one(q, "select payload from inspection_snapshots where inspection_id=$1 and kind='submit' order by seq desc limit 1", [i.id]) : null;
  const P = snap?.payload; const list = P?.reports?.length ? P.reports : await reportsFor(q, i);
  const pick = wanted ? list.find((r: any) => r.report_id === wanted) : list.find((r: any) => r.is_default) ?? list[0]; if (!pick) throw notFound('Mẫu phiếu chưa có báo cáo đã phát hành');
  const rv = await one(q, 'select layout from report_versions where id=$1', [pick.version_id]);
  const t = await one(q, 'select t.name,t.code,v.version from templates t join template_versions v on v.id=$2 where t.id=$1', [i.template_id, i.template_version_id]);
  const values = stripForRole(def, P?.values ?? evaluateForm(def, i.data, i.context).values, u.role); const vn = (d: any) => (d ? new Date(d).toISOString() : null);
  const data: ReportData = { def, values, ctx: P?.context ?? i.context, company: P?.company ?? await company(q), approvals: P?.approvals ?? await approvals(q, i.id), ncrs: P?.ncrs ?? await ncrsOf(q, i.id), img: () => null, meta: { code: i.code, status: i.status, result: P?.result ?? i.result, templateName: t.name, templateCode: t.code, templateVersion: t.version, submittedAt: vn(i.submitted_at), approvedAt: vn(i.approved_at), draft: i.status !== 'approved' } };
  const ids = collectMedia(def, values).map(m => m.id); const map = new Map<string, string>();
  for (const a of await rows(q, 'select id,mime,storage_key from attachments where inspection_id=$1 and id::text=any($2)', [i.id, ids])) try { map.set(a.id, `data:${a.mime};base64,${(await media.get(a.storage_key)).toString('base64')}`); } catch { /* báo cáo sẽ ghi [thiếu ảnh] */ }
  data.img = id => map.get(id) ?? null; return { data, layout: rv.layout, name: pick.name };
}
export async function toXlsx(layout: ReportLayout, d: ReportData): Promise<Buffer> {
  const wb = new ExcelJS.Workbook(); wb.creator = 'VHG QC'; const ix = indexForm(d.def.form);
  const ws = wb.addWorksheet('Báo cáo', { pageSetup: { paperSize: (layout.page.size === 'A3' ? 8 : 9) as any, orientation: layout.page.orientation, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  const W = Math.max(8, ...layout.body.filter(b => b.type === 'table').map(b => (tableModel(d, b)?.cols.length ?? 0) + 1)); ws.columns = Array.from({ length: W }, (_, i) => ({ width: i ? 18 : 8 }));
  const line = { style: 'thin' as const, color: { argb: 'FF999999' } }, border = { top: line, left: line, bottom: line, right: line }, fill = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFE6F0EE' } };
  const color: any = { ok: 'FF126B33', bad: 'FFB3221D', warn: 'FF9A4507' };
  const put = (vals: any[], o: any = {}) => { const r = ws.addRow(vals); r.eachCell({ includeEmpty: true }, c => { c.alignment = { wrapText: true, vertical: 'top', ...o.align }; if (o.bold) c.font = { bold: true, size: o.size }; if (o.border) c.border = border; if (o.fill) c.fill = fill; }); return r; };
  const full = (v: string, o: any = {}) => { const r = put([v], o); ws.mergeCells(r.number, 1, r.number, W); return r; };
  const plain = (s: string) => String(s ?? '').replace(/\{([^}]+)\}/g, (_, k) => ({ 'report.code': d.meta.code, 'report.template': d.meta.templateName, 'report.templateCode': d.meta.templateCode, 'report.version': String(d.meta.templateVersion) } as any)[k.trim()] ?? refValue(d, k.trim()));
  if (d.meta.draft) full('BẢN NHÁP – CHƯA DUYỆT', { bold: true, align: { horizontal: 'center' } });
  for (const b of [...layout.header, ...layout.body]) {
    if (b.type === 'logo') { full(d.company.nameEn, { bold: true }); full(d.company.name); if (b.right) full(plain(b.right)); }
    else if (b.type === 'text') full(plain(b.text), { bold: b.bold, size: b.size, align: { horizontal: b.align } });
    else if (b.type === 'spacer' || b.type === 'divider') ws.addRow([]);
    else if (b.type === 'fields') { if (b.title) full(plain(b.title), { bold: true, fill: true }); for (const it of b.items ?? []) { const r = put([it.label || refLabel(d.def, it.ref), '', refWithUnit(d, it.ref)], { border: true }); ws.mergeCells(r.number, 1, r.number, 2); ws.mergeCells(r.number, 3, r.number, W); } }
    else if (b.type === 'table') {
      const m = tableModel(d, b); if (!m) continue; if (b.title !== '') full(plain(b.title ?? m.t.label), { bold: true, fill: true });
      put(['#', ...m.cols.map(x => (x.w.label || x.c.label) + (x.c.unit ? ` (${x.c.unit})` : ''))], { bold: true, border: true });
      m.rows.forEach((r, i) => { const vals = m.cols.map(x => { const v = r[x.c.id]; return typeof v === 'number' ? v : isPhoto(x.c) ? (v?.length ? `${v.length} ảnh` : '') : formatValue(x.c, v, d.ctx); }); const row = put([i + 1, ...vals], { border: true }); m.cols.forEach((x, k) => { const t = toneOf(x.c, r[x.c.id]); if (t && color[t]) row.getCell(k + 2).font = { color: { argb: color[t] }, bold: true }; }); });
      if (m.totals) put(['', ...m.totals], { bold: true, border: true });
    } else if (b.type === 'conclusion') { const c = ix.fields.get(b.ref)?.comp ?? ix.order.find(x => x.type === 'conclusion'); const v = c ? d.values[c.id] : d.meta.result; const r = full(`${plain(b.title ?? 'KẾT LUẬN')}: ${formatValue(c, v, d.ctx) || 'Chưa kết luận'}`, { bold: true, size: 13, align: { horizontal: 'center' } }); const t = toneOf(c, v); if (t && color[t]) r.getCell(1).font = { bold: true, size: 13, color: { argb: color[t] } }; }
    else if (b.type === 'ncr' && d.ncrs.length) { full('NCR', { bold: true, fill: true }); d.ncrs.forEach(n => put([n.code, n.title, n.severity, n.status], { border: true })); }
    else if (b.type === 'approvals') { full('Lịch sử duyệt', { bold: true, fill: true }); d.approvals.forEach(a => put([a.level, a.name, a.action, VN(a.at), a.note], { border: true })); }
    else if (b.type === 'signatures') { ws.addRow([]); put((b.items ?? []).flatMap((s: any) => [s.title, '']), { bold: true }); put((b.items ?? []).flatMap((s: any) => [s.source === 'inspector' ? d.ctx.user.name : s.source === 'approver' ? d.approvals.filter(a => ['approve', 'exception'].includes(a.action)).at(-1)?.name ?? '' : d.values[s.source]?.name ?? '', ''])); }
  }
  const pics = collectMedia(d.def, d.values).filter(m => !m.signature && d.img(m.id));
  if (pics.length) { const s = wb.addWorksheet('Hình ảnh'); s.columns = [{ width: 40 }, { width: 45 }]; pics.slice(0, 200).forEach((m, i) => { const [, ext, b64] = /^data:image\/(\w+);base64,(.+)$/s.exec(d.img(m.id)!)!; const r = s.getRow(i + 1); r.height = 150; r.getCell(1).value = `${m.label}${m.caption ? ` – ${m.caption}` : ''}`; r.getCell(1).alignment = { wrapText: true, vertical: 'top' }; if (ext !== 'webp') s.addImage(wb.addImage({ base64: b64, extension: ext as 'png' | 'jpeg' }), { tl: { col: 1, row: i }, ext: { width: 260, height: 195 } }); }); }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/**
 * Map a Base Service payload to purchase orders.
 * The Base Service format is not specified yet, so the mapper accepts common shapes:
 *   - a single PO object, an array of POs, or wrappers {data|po|pos|purchase_orders|orders|items: …}
 *   - field aliases for PO number, product, factory, buyer, ETD and lines.
 * Anything it cannot map is reported (and the raw payload is kept in webhook_events)
 * so the mapping can be adjusted once real data arrives.
 */
type J = Record<string, unknown>;

export interface Attr { label: string; value: string }
export interface CustomField extends Attr { details?: Attr[] }
export interface MappedLine { code: string; name: string; qty: number; unit: string; attrs?: Attr[] }
export interface MappedPo {
  id: string; product: string; factory: string; buyer: string; etd: string | null; lines: MappedLine[];
  customFields?: CustomField[]; sourceUrl?: string | null;
}
export interface MapResult { pos: MappedPo[]; problems: string[] }

const isObj = (v: unknown): v is J => !!v && typeof v === 'object' && !Array.isArray(v);
const norm = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Case/format-insensitive field lookup: pick(o, 'po_number', 'poNumber', …). */
function pick(o: J, ...keys: string[]): unknown {
  const want = keys.map(norm);
  for (const [k, v] of Object.entries(o)) if (want.includes(norm(k)) && v !== null && v !== undefined && v !== '') return v;
  return undefined;
}
const str = (v: unknown) => (v === undefined || v === null ? '' : typeof v === 'object' ? (pick(v as J, 'name', 'title', 'code') as string ?? '') : String(v)).toString().trim();

const PO_KEYS = ['po_number', 'poNumber', 'po_no', 'poNo', 'po', 'po_id', 'poId', 'po_code', 'purchase_order', 'purchaseOrderNumber', 'order_number', 'orderNo', 'so_po', 'number', 'code', 'id'];
const LINE_KEYS = ['lines', 'po_lines', 'poLines', 'items', 'line_items', 'lineItems', 'products', 'details', 'order_lines'];

export function normalizePoId(raw: string): string | null {
  let s = raw.trim().replace(/\s+/g, '');
  if (!s) return null;
  if (/^\d+$/.test(s)) s = `PO-${s}`; // Base PO "56191" → app convention "PO-56191"
  s = s.replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 80);
  return /^[A-Za-z0-9._-]{1,80}$/.test(s) ? s : null;
}

function toDate(v: unknown): string | null {
  if (v === undefined || v === null || v === '') return null;
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s); // dd/mm/yyyy (VN)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const n = Number(s);
  if (Number.isFinite(n) && n > 1e9) return new Date(n > 1e12 ? n : n * 1000).toISOString().slice(0, 10); // epoch
  return null;
}

function mapLine(l: unknown, i: number): MappedLine | null {
  if (!isObj(l)) return null;
  const code = str(pick(l, 'code', 'item_code', 'itemCode', 'sku', 'product_code', 'productCode', 'item_no', 'model', 'part_no'));
  const name = str(pick(l, 'name', 'description', 'desc', 'product_name', 'productName', 'item_name', 'itemName', 'title', 'product'));
  const qtyRaw = pick(l, 'qty', 'quantity', 'order_qty', 'orderQty', 'amount', 'so_luong');
  const qty = Math.max(0, Math.round(Number(String(qtyRaw ?? '0').replace(/,/g, '')) || 0));
  const unit = str(pick(l, 'unit', 'uom', 'unit_name', 'unitName', 'dvt', 'don_vi')) || 'pcs';
  if (!code && !name) return null;
  return { code: (code || name).slice(0, 120), name: (name || code).slice(0, 300), qty, unit: unit.slice(0, 20) };
}

function candidates(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!isObj(payload)) return [];
  for (const k of ['data', 'po', 'pos', 'purchase_orders', 'purchaseOrders', 'orders', 'order', 'payload', 'record', 'object']) {
    const v = pick(payload, k);
    if (Array.isArray(v)) return v;
    if (isObj(v)) return pick(v, ...PO_KEYS) !== undefined ? [v] : candidates(v);
  }
  return [payload];
}

export function mapPayload(payload: unknown): MapResult {
  if (isBaseServicePayload(payload)) return mapBaseServicePayload(payload);
  const pos: MappedPo[] = [];
  const problems: string[] = [];
  candidates(payload).forEach((c, i) => {
    if (!isObj(c)) {
      problems.push(`#${i + 1}: không phải object`);
      return;
    }
    const rawId = str(pick(c, ...PO_KEYS));
    const id = normalizePoId(rawId);
    if (!id) {
      problems.push(`#${i + 1}: không tìm thấy số PO (các trường: ${Object.keys(c).slice(0, 15).join(', ')})`);
      return;
    }
    const linesRaw = pick(c, ...LINE_KEYS);
    const lines = (Array.isArray(linesRaw) ? linesRaw : []).map(mapLine).filter((x): x is MappedLine => !!x);
    if (Array.isArray(linesRaw) && lines.length < linesRaw.length) problems.push(`${id}: bỏ qua ${linesRaw.length - lines.length} dòng không đọc được`);
    pos.push({
      id,
      product: (str(pick(c, 'product', 'product_name', 'productName', 'description', 'title', 'name', 'subject')) || lines[0]?.name || id).slice(0, 300),
      factory: (str(pick(c, 'factory', 'supplier', 'vendor', 'supplier_name', 'vendorName', 'manufacturer', 'xuong', 'nha_may')) || 'Chưa rõ').slice(0, 200),
      buyer: (str(pick(c, 'buyer', 'customer', 'client', 'customer_name', 'customerName', 'khach_hang')) || 'Chưa rõ').slice(0, 200),
      etd: toDate(pick(c, 'etd', 'ship_date', 'shipDate', 'delivery_date', 'deliveryDate', 'due_date', 'dueDate', 'eta', 'deadline')),
      lines,
    });
  });
  return { pos, problems };
}

// ── Base Service (service.base.vn) "webhook_output" block ──────────────────
// Fields are `service_<field>`; table/reference fields are base64(JSON), and
// table cells may themselves be base64(JSON) reference objects.
export function isBaseServicePayload(p: unknown): p is J {
  return isObj(p) && (typeof p.service_so_po === 'string' || p.block_metatype === 'webhook_output');
}

function b64json(v: unknown): unknown {
  if (typeof v !== 'string' || v.length < 4 || v.length % 4 !== 0 || !/^[A-Za-z0-9+/]+=*$/.test(v)) return v;
  try {
    return deepDecode(JSON.parse(Buffer.from(v, 'base64').toString('utf8')));
  } catch {
    return v;
  }
}
function deepDecode(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(b64json).map((x) => (Array.isArray(x) ? deepDecode(x) : x));
  return b64json(v);
}
/** Title of a Base reference value: {title} | {value} | [ [ {title}, … ] ] */
function refTitle(v: unknown): string {
  const d = typeof v === 'string' ? b64json(v) : v;
  if (isObj(d)) return str(d.title ?? d.value);
  if (Array.isArray(d)) for (const x of d) { const t = refTitle(x); if (t) return t; }
  return '';
}
const num = (v: unknown) => {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : NaN;
};
/** Base sends dates as epoch seconds at local (UTC+7) midnight. */
function baseDate(v: unknown): string | null {
  const n = num(v);
  if (!n) return toDate(v);
  return new Date((n + 7 * 3600) * 1000).toISOString().slice(0, 10);
}

export function mapBaseServicePayload(p: J): MapResult {
  const problems: string[] = [];
  const id = normalizePoId(str(p.service_so_po) || str(p.root_name));
  if (!id) return { pos: [], problems: ['Base Service: thiếu service_so_po'] };

  // Every `service_*` field: detail tables become PO lines (merged into one table), the rest custom fields.
  const keys = Object.keys(p).filter((k) => k.startsWith('service_') && k !== 'service_id');
  const detailKeys = keys.filter(isDetailKey);
  const lines: MappedLine[] = [];
  const customFields: CustomField[] = [];
  for (const k of detailKeys) {
    const rows = deepDecode(p[k]);
    if (!Array.isArray(rows)) continue;
    const label = labelOf(k);
    rows.forEach((r, i) => {
      if (!Array.isArray(r)) return;
      const l = baseLine(r, detailKeys.length > 1 ? label : '');
      if (l) lines.push(l);
      else if (str(r[0]) || str(r[1])) problems.push(`${id}: ${label} dòng ${i + 1} không đọc được số lượng`);
      // Totals row of the detail table (AMOUNT column is USD per the Base headers).
      else if (str(r[8]) !== '') customFields.push({ label: detailKeys.length > 1 ? `Tổng thành tiền PO lines – ${label}` : 'Tổng thành tiền PO lines', value: usd(str(r[8])) });
    });
  }
  for (const k of keys) if (!isDetailKey(k)) customFields.push(baseCustomField(k, p[k]));

  const factory = refTitle(p.service_ben_ban) || str(p.service_auto_nha_cung_cap) || refTitle(p.service_cang_do_hang) || 'Chưa rõ';
  const buyer = refTitle(p.service_ben_mua) || refTitle(p.service_phap_nhan) || 'Chưa rõ';
  const product = lines.length
    ? lines[0].name + (lines.length > 1 ? ` (+${lines.length - 1} mã khác)` : '')
    : str(p.root_content) || id;
  const etdKey = keys.find((k) => /delivery_date|ngay_giao/.test(k));
  const link = str(p.link);
  return {
    pos: [{
      id, product: product.slice(0, 300), factory: factory.slice(0, 200), buyer: buyer.slice(0, 200),
      etd: etdKey ? baseDate(p[etdKey]) : null, lines, customFields,
      sourceUrl: /^https:\/\/[a-z0-9.-]*base\.vn\//i.test(link) ? link.slice(0, 500) : null,
    }],
    problems,
  };
}

/** Labels for Base Service field slugs (the payload carries slugs only). Unknown slugs are humanised. */
const BASE_LABELS: Record<string, string> = {
  so_po: 'Số PO', ben_ban: 'Bên bán', ben_mua: 'Bên mua', hang_mau: 'Hàng mẫu', phap_nhan: 'Pháp nhân',
  cang_do_hang: 'Cảng dỡ hàng', total_amount: 'Tổng tiền', file_chung_tu: 'File chứng từ',
  auto_nha_cung_cap: 'Nhà cung cấp', ngay_framework_agreement: 'Ngày Framework Agreement',
  delivery_datengay_giao_hang: 'Delivery date / Ngày giao hàng',
  ban_ve_ky_thuat_tieu_chuan_danh_: 'Bản vẽ kỹ thuật / tiêu chuẩn đánh giá',
  woodaxis_purchase_order_details: 'Woodaxis purchase order details',
};
function labelOf(key: string): string {
  const slug = key.replace(/^service_/, '');
  if (BASE_LABELS[slug]) return BASE_LABELS[slug];
  const t = slug.replace(/_+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
/** "54100.5" → "54,100.50 USD"; anything non-numeric is returned unchanged. */
function usd(v: string): string {
  const n = Number(v.replace(/,/g, ''));
  return v.trim() !== '' && Number.isFinite(n) ? `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD` : v;
}
const isDetailKey =(k: string) => /detail|chi_tiet/.test(k);
const cut = (v: string, n = 4000) => v.slice(0, n);

/** Sub-fields of a Base reference record {title, vals:[{id,name,value}]} (non-empty, without the name echo). */
function refVals(o: J): Attr[] {
  const vals = Array.isArray(o.vals) ? o.vals : [];
  return vals
    .filter((v): v is J => isObj(v) && v.id !== '_name' && str(v.value) !== '')
    .map((v) => ({ label: str(v.name), value: cut(str(v.value)) }));
}
/** Reference records inside a decoded value (record, table row, or table). */
function refs(v: unknown): J[] {
  if (isObj(v)) return 'vals' in v ? [v] : [];
  if (Array.isArray(v)) {
    if (Array.isArray(v[0])) return v.flatMap(refs);
    return isObj(v[0]) && 'vals' in v[0] ? [v[0]] : [];
  }
  return [];
}

function baseCustomField(key: string, raw: unknown): CustomField {
  const label = labelOf(key);
  const v = deepDecode(raw);
  if (typeof v === 'string' && /^\d{9,11}$/.test(v) && /date|ngay/.test(key)) {
    const d = baseDate(v);
    return { label, value: d ? d.split('-').reverse().join('/') : v };
  }
  const rs = refs(v);
  if (rs.length) {
    const details = rs.length === 1
      ? refVals(rs[0])
      : rs.flatMap((r) => refVals(r).map((a) => ({ label: `${str(r.title)} · ${a.label}`, value: a.value })));
    return { label, value: cut(rs.map((r) => str(r.title)).filter(Boolean).join(', ')), details };
  }
  if (Array.isArray(v)) {
    const flat = (v.flat(3) as unknown[]).map((x) => (isObj(x) ? str(x.name ?? x.title ?? x.url ?? x.value) : str(x))).filter(Boolean);
    return { label, value: cut(flat.join(', ')) };
  }
  if (typeof v === 'string' && /amount|tien/.test(key)) {
    const m = /^\s*([\d.,]+)\s*(usd)?\s*$/i.exec(v);
    if (m) return { label, value: usd(m[1]) };
  }
  return { label, value: cut(isObj(v) ? JSON.stringify(v) : str(v)) };
}

/**
 * Detail-table row: [itemRef, description, no, poNo, ?, qty, ?, unitPriceRef, amount, …, note].
 * Positional cells carry no labels in the payload: known positions are named,
 * already-used ones (description, no, PO number, qty) are skipped, others shown as "Cột n".
 */
/** Base detail-table columns, in order (as shown on Base). Item code / product name / quantity map to the line itself. */
const DETAIL_COLS = ['ITEM CODE', 'PRODUCT NAME', 'CONT #NO.', 'PO', 'PO LINE', 'QUANTITY', 'UNIT', 'UNIT PRICE (USD)', 'AMOUNT',
  'VAT (%)', 'VAT AMOUNT', 'TOTAL AMOUNT', 'CARGO READY DATE', 'NOTE'];
const LINE_SELF = new Set([0, 1, 5]);
function baseLine(r: unknown[], table: string): MappedLine | null {
  const item = r[0];
  const code = isObj(item) ? str(item.title) : str(item);
  const desc = isObj(r[1]) ? str(r[1].value) : str(r[1]);
  if (!code && !desc) return null; // totals row
  const qty = num(r[5]);
  if (!(qty > 0)) return null;
  const cell = (i: number) => (isObj(r[i]) ? str((r[i] as J).value) : str(r[i]));
  const attrs: Attr[] = [];
  if (table) attrs.push({ label: 'Bảng', value: table });
  r.forEach((_, i) => {
    if (LINE_SELF.has(i)) return;
    let val = cell(i);
    const label = DETAIL_COLS[i] ?? `Cột ${i + 1}`;
    if (label === 'CARGO READY DATE' && /^\d{9,11}$/.test(val)) val = (baseDate(val) ?? val).split('-').reverse().join('/');
    if (val === '' && !DETAIL_COLS[i]) return;
    attrs.push({ label, value: cut(val, 1000) });
  });
  // Extra attributes of the item master record (e.g. Door Style, Color) after the table columns.
  if (isObj(item)) for (const a of refVals(item)) if (a.label !== 'Description' && !/^Đơn giá/.test(a.label)) attrs.push(a);
  const unit = cell(6);
  return { code: (code || desc).slice(0, 120), name: (desc || code).slice(0, 300), qty: Math.round(qty), unit: unit && !/^\d+$/.test(unit) ? unit.slice(0, 20) : 'pcs', attrs };
}


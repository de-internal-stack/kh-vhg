export class ApiError extends Error { status: number; data: any; constructor(status: number, message: string, data: any = {}) { super(message); this.status = status; this.data = data; } }
export const isNetwork = (e: any) => e instanceof ApiError && e.status === 0;
let onUnauth = () => {}; export const setUnauthHandler = (f: () => void) => { onUnauth = f; };
export async function api<T = any>(method: string, path: string, body?: any, opt: { raw?: Blob; timeout?: number } = {}): Promise<T> {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), opt.timeout ?? 30000); let r: Response;
  try { r = await fetch(`/api${path}`, { method, credentials: 'same-origin', signal: ac.signal, headers: { 'x-vhg': '1', ...(opt.raw ? { 'content-type': opt.raw.type } : body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: opt.raw ?? (body !== undefined ? JSON.stringify(body) : undefined) }); }
  catch { throw new ApiError(0, 'Không kết nối được máy chủ'); } finally { clearTimeout(t); }
  const json = /json/.test(r.headers.get('content-type') ?? ''); const d = json ? await r.json().catch(() => ({})) : await r.blob();
  if (!r.ok) { if (r.status === 401 && path !== '/login') onUnauth(); if ([502, 503, 504].includes(r.status) && !json) throw new ApiError(0, 'Máy chủ đang bận'); throw new ApiError(r.status, (d as any)?.error ?? `Lỗi ${r.status}`, d); }
  return d as T;
}
export const get = <T = any>(p: string) => api<T>('GET', p), post = <T = any>(p: string, b: any = {}) => api<T>('POST', p, b), put = <T = any>(p: string, b: any = {}) => api<T>('PUT', p, b), patch = <T = any>(p: string, b: any = {}) => api<T>('PATCH', p, b), del = <T = any>(p: string) => api<T>('DELETE', p);
export const qs = (o: Record<string, any>) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(o)) if (v != null && v !== '' && v !== false) p.set(k, v === true ? '1' : String(v)); const s = p.toString(); return s ? `?${s}` : ''; };
export async function download(path: string, name?: string) { const b = await api<Blob>('GET', path, undefined, { timeout: 90000 }); saveBlob(b instanceof Blob ? b : new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' }), name ?? 'tai-ve'); }
export function saveBlob(b: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

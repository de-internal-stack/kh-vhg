/** Thin fetch wrapper: same-origin cookie auth, CSRF header, timeout, error classification. */
export type ApiErrorKind = 'network' | 'auth' | 'forbidden' | 'client' | 'server';

export class ApiError extends Error {
  constructor(public kind: ApiErrorKind, public status: number, public code: string, message: string, public body?: unknown) {
    super(message);
  }
  /** Worth retrying later automatically? */
  get transient() {
    return this.kind === 'network' || this.kind === 'server' || this.status === 429;
  }
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; form?: FormData; timeoutMs?: number } = {}): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 20000);
  const headers: Record<string, string> = { 'X-Requested-With': 'vhg-qc' };
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  let res: Response;
  try {
    res = await fetch(path, { method: opts.method ?? (body ? 'POST' : 'GET'), headers, body, credentials: 'same-origin', signal: ctrl.signal, cache: 'no-store' });
  } catch {
    throw new ApiError('network', 0, 'network', 'Không kết nối được máy chủ');
  } finally {
    clearTimeout(t);
  }
  let json: unknown = null;
  const text = await res.text().catch(() => '');
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON (e.g. proxy error page) */
  }
  if (res.ok) return json as T;
  const err = (json as { error?: { code?: string; message?: string } })?.error;
  const kind: ApiErrorKind = res.status === 401 ? 'auth' : res.status === 403 ? 'forbidden' : res.status >= 500 || res.status === 0 ? 'server' : 'client';
  // A gateway error without our JSON envelope means the API is unreachable.
  if (!err && res.status >= 502) throw new ApiError('network', res.status, 'gateway', 'Máy chủ tạm thời không truy cập được');
  throw new ApiError(kind, res.status, err?.code ?? 'error', err?.message ?? `Lỗi ${res.status}`, json);
}

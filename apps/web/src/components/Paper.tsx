import { useEffect, useRef, useState } from 'react'; import { Spin } from '../lib/ui.tsx';
/** Bản xem trước báo cáo thu nhỏ vừa bề rộng khung (điện thoại, khổ ngang, A3). HTML chạy trong iframe sandbox. */
export function Paper({ html, src, height = '100%' }: { html?: string; src?: string; height?: string }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(0), [h, setH] = useState(0), [got, setGot] = useState<{ src: string; html?: string; err?: string } | null>(null);
  useEffect(() => { const o = new ResizeObserver(e => { setW(e[0].contentRect.width); setH(e[0].contentRect.height); }); o.observe(box.current!); return () => o.disconnect(); }, []);
  useEffect(() => { if (!src) return; const c = new AbortController(); setGot(null); fetch(src, { signal: c.signal }).then(async r => setGot(r.ok ? { src, html: await r.text() } : { src, err: 'Không tạo được bản xem trước' })).catch(() => { if (!c.signal.aborted) setGot({ src, err: 'Cần kết nối mạng để xem báo cáo' }); }); return () => c.abort(); }, [src]);
  const doc = html ?? (got?.src === src ? got?.html : undefined); const page = (Number(/body\{width:(\d+)mm/.exec(doc ?? '')?.[1]) || 210) * 96 / 25.4 + 40, z = w ? Math.min(1, w / page) : 1;
  return <div ref={box} style={{ height, overflow: 'hidden', background: '#d9dedc' }}>{doc ? <iframe title="Xem trước báo cáo" sandbox="" srcDoc={doc} style={{ display: 'block', border: 0, width: w / z, height: h / z, transform: `scale(${z})`, transformOrigin: '0 0' }} /> : got?.err ? <p className="empty" role="alert">{got.err}</p> : src ? <Spin /> : null}</div>;
}

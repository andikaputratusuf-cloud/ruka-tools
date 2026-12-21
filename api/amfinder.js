import { send, fail, UA, requireUser } from './_util.js';

export const config = { maxDuration: 60 };
const HOST = 'https://amfinder.web.id';

async function readSSE(endpoint, wanted) {
  const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 52000);
  try {
    const r = await fetch(endpoint, { signal: ac.signal, headers: { accept: 'text/event-stream', 'user-agent': UA, referer: HOST + '/' } });
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    const dec = new TextDecoder(); let buf = '', out = null;
    for await (const chunk of r.body) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = /(?:^|\n)event:[ \t]*(.+)/.exec(block)?.[1]?.trim(); const raw = /(?:^|\n)data:[ \t]?([\s\S]*)/.exec(block)?.[1];
        if (ev === 'error') { let m = raw; try { m = JSON.parse(raw).message || raw; } catch { /* teks biasa */ } throw new Error(m); }
        if (ev === wanted) { try { out = JSON.parse(raw); } catch { out = raw; } return out; }
      }
    }
    return out;
  } finally { clearTimeout(timer); }
}

export default async function handler(req, res) {
  if (!(await requireUser(req, res))) return;
  const { url, q } = req.query || {};
  try {
    if (q) {
      const r = await readSSE(`${HOST}/api/search?mode=pick&q=${encodeURIComponent(String(q).slice(0, 120))}`, 'candidates');
      if (!r) return fail(res, 502, 'Tidak ada hasil');
      return send(res, 200, { ok: true, result: r.items ?? r });
    }
    if (!url || !/^https?:\/\/([a-z0-9-]+\.)*tiktok\.com\//i.test(url)) return fail(res, 400, 'Masukkan link TikTok yang valid');
    const r = await readSSE(`${HOST}/api/find?url=${encodeURIComponent(url)}&bat=NaN&chg=0`, 'result');
    if (!r) return fail(res, 502, 'Koneksi ditutup sebelum ada hasil');
    if (r.ok === false) return fail(res, 502, r.error || 'Server sumber menolak');
    send(res, 200, { ok: true, result: r });
  } catch (e) { fail(res, 502, e.name === 'AbortError' ? 'Waktu habis (timeout)' : e.message); }
}

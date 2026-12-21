import { createHash } from 'node:crypto';
import { send, fail, readJson, UA, tfetch, requireUser } from './_util.js';

export const config = { maxDuration: 60 };
const BASE = 'https://youtubedl.siputzx.my.id';

function solvePow(challenge, difficulty) {
  const prefix = '0'.repeat(Number(difficulty));
  for (let n = 0; n < 10_000_000; n++) {
    if (createHash('sha256').update(challenge + n).digest('hex').startsWith(prefix)) return String(n);
  }
  throw new Error('PoW timeout');
}

// jar cookie sederhana
function makeClient() {
  const jar = {};
  const cookie = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
  const store = r => { for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(';'); const i = kv.indexOf('='); if (i > 0) jar[kv.slice(0, i).trim()] = kv.slice(i + 1).trim(); } };
  const base = { 'user-agent': UA, accept: 'application/json, text/plain, */*', origin: BASE, referer: BASE + '/' };
  return {
    async post(path, body) { const r = await tfetch(BASE + path, { method: 'POST', headers: { ...base, 'content-type': 'application/json', cookie: cookie() }, body: JSON.stringify(body) }); store(r); return { status: r.status, data: await r.json().catch(() => ({})) }; },
    async get(path, q) { const r = await tfetch(BASE + path + '?' + new URLSearchParams(q), { headers: { ...base, cookie: cookie() } }); store(r); return { status: r.status, data: await r.json().catch(() => ({})) }; },
  };
}

export default async function handler(req, res) {
  if (!(await requireUser(req, res))) return;
  if (req.method !== 'POST') return fail(res, 405, 'Gunakan POST');
  const { url, type } = await readJson(req);
  if (!/^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url || '')) return fail(res, 400, 'Link YouTube tidak valid');
  const t = type === 'audio' ? 'audio' : 'merge';
  try {
    const c = makeClient();
    const ch = await c.post('/akumaudownload', { url, type: t });
    if (ch.status !== 200 || !ch.data.challenge) return fail(res, 502, `Challenge gagal (HTTP ${ch.status})`);
    const nonce = solvePow(ch.data.challenge, ch.data.difficulty);
    const v = await c.post('/cekpunyaku', { url, type: t, nonce });
    if (v.status !== 200) return fail(res, 502, `Verifikasi gagal (HTTP ${v.status})`);
    const deadline = Date.now() + 48000;
    while (Date.now() < deadline) {
      const d = await c.get('/download', { url, type: t });
      if (d.data.status === 'completed' && d.data.fileUrl) return send(res, 200, { ok: true, url: BASE + d.data.fileUrl });
      if (d.data.status === 'failed') return fail(res, 502, d.data.error || 'Proses gagal');
      await new Promise(r => setTimeout(r, 3000));
    }
    fail(res, 504, 'Waktu habis. Coba lagi atau gunakan video yang lebih pendek.');
  } catch (e) { fail(res, 502, 'Gagal: ' + e.message); }
}

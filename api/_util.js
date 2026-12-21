// Util bersama untuk fungsi serverless Vercel (tanpa dependensi).
export const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36';

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}
export const fail = (res, status, error) => send(res, status, { ok: false, error });

export async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}

/** Cegah SSRF: hanya http(s) ke host publik. */
export function assertPublicUrl(u) {
  let p; try { p = new URL(u); } catch { throw new Error('URL tidak valid'); }
  if (!/^https?:$/.test(p.protocol)) throw new Error('Hanya http/https');
  const h = p.hostname;
  if (/^(localhost|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h.endsWith('.local') || h.includes(':')) throw new Error('Host tidak diizinkan');
  return p;
}

/** fetch dengan timeout */
export async function tfetch(url, opts = {}, ms = 20000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ac.signal }); } finally { clearTimeout(t); }
}

/** Verifikasi token Supabase milik pemanggil. Kembalikan user, atau null (respons error sudah dikirim). */
const hits = new Map();
export async function requireUser(req, res, { limit = 20 } = {}) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) { fail(res, 500, 'Server belum dikonfigurasi (SUPABASE_URL / SUPABASE_ANON_KEY).'); return null; }
  const m = /^Bearer (.+)$/.exec(req.headers?.authorization || '');
  if (!m) { fail(res, 401, 'Login dulu untuk memakai fitur ini.'); return null; }
  let r; try { r = await tfetch(url.replace(/\/$/, '') + '/auth/v1/user', { headers: { apikey: key, authorization: 'Bearer ' + m[1] } }, 8000); } catch { fail(res, 502, 'Gagal memverifikasi sesi.'); return null; }
  if (!r.ok) { fail(res, 401, 'Sesi tidak valid, silakan login ulang.'); return null; }
  const user = await r.json();
  // pembatas laju sederhana per user (per instance serverless)
  const now = Date.now(), arr = (hits.get(user.id) || []).filter(t => now - t < 60000);
  if (arr.length >= limit) { fail(res, 429, 'Terlalu banyak permintaan, tunggu semenit.'); return null; }
  arr.push(now); hits.set(user.id, arr); if (hits.size > 5000) hits.clear();
  return user;
}

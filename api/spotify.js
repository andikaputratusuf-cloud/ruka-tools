import { send, fail, requireUser, UA, tfetch } from './_util.js';

const H = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36', 'accept-language': 'id-ID,id;q=0.9,en;q=0.8' };
export default async function handler(req, res) {
  if (!(await requireUser(req, res))) return;
  const m = /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|artist|playlist)\/([A-Za-z0-9]{10,30})/.exec(String(req.query?.url || ''));
  if (!m) return fail(res, 400, 'Masukkan link Spotify track / album / artist / playlist yang valid');
  const [, type, id] = m; const clean = `https://open.spotify.com/${type}/${id}`;
  try {
    const [o, p] = await Promise.all([tfetch('https://open.spotify.com/oembed?url=' + encodeURIComponent(clean), { headers: H }), tfetch(clean, { headers: H })]);
    if (!o.ok) return fail(res, 404, `${type} tidak ditemukan (HTTP ${o.status})`);
    const oe = await o.json(); const html = p.ok ? await p.text() : '';
    const meta = n => (new RegExp(`<meta[^>]+(?:property|name)="${n}"[^>]+content="([^"]*)"`, 'i').exec(html) || [])[1] || null;
    const dec = s => s && s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'");
    send(res, 200, { ok: true, data: { type, id, url: clean, title: oe.title || dec(meta('og:title')), description: dec(meta('og:description')), thumbnail: oe.thumbnail_url || meta('og:image'), releaseDate: meta('music:release_date'), previewAudio: meta('og:audio') } });
  } catch (e) { fail(res, 502, 'Gagal mengambil data: ' + e.message); }
}

import { send, fail, requireUser, UA, tfetch } from './_util.js';

const BASE = 'https://www.shazam.com', STORE = 'us', LOCALE = 'en-us', PAGE_LOCALE = 'id';
const slugify = v => String(v || 'song').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'song';

async function token() {
  const r = await tfetch(`${BASE}/services/musickit/validate`, { headers: { 'user-agent': UA } });
  const t = r.headers.get('x-shz-validation');
  if (!r.ok || !t) throw new Error(`Token MusicKit gagal (HTTP ${r.status}); situs sumber mungkin berubah.`);
  return t;
}
async function search(term) {
  const t = await token();
  const r = await tfetch(`https://api.music.apple.com/v1/catalog/${STORE}/search?${new URLSearchParams({ term, types: 'songs', limit: '8', l: LOCALE })}`, { headers: { authorization: `Bearer ${t}`, origin: BASE, 'user-agent': UA } });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(`Pencarian gagal (HTTP ${r.status})`);
  return (j.results?.songs?.data || []).map(s => { const a = s.attributes || {}; return { id: String(s.id), slug: slugify(a.name), title: a.name, artist: a.artistName, album: a.albumName, genre: a.genreNames?.[0] || null, duration: a.durationInMillis ? Math.round(a.durationInMillis / 1000) : null, releaseDate: a.releaseDate?.slice(0, 10) || null, artwork: a.artwork?.url?.replace('{w}x{h}', '600x600') || null }; });
}
async function detail(id, slug) {
  const url = `${BASE}/${PAGE_LOCALE}/song/${id}/${slug || 'song'}`;
  const r = await tfetch(url, { headers: { 'user-agent': UA, accept: 'text/html' } });
  if (!r.ok) throw new Error(`Halaman lagu HTTP ${r.status}`);
  const html = await r.text();
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] || url;
  const cid = canonical.match(/\/song\/(\d+)/)?.[1];
  if (cid && cid !== String(id)) throw new Error('Situs mengembalikan lagu lain, coba lagi.');
  const raw = html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  let ld = null; try { ld = raw ? JSON.parse(raw) : null; } catch { /* abaikan */ }
  if (!ld) throw new Error('Struktur halaman berubah: data lagu tidak ditemukan.');
  const lyrics = ld?.recordingOf?.lyrics?.text ? ld.recordingOf.lyrics.text.split(/\r?\n/).map(l => l.trim()).filter(Boolean) : null;
  return { id: String(id), title: ld.name || null, artist: typeof ld.byArtist === 'string' ? ld.byArtist : ld.byArtist?.name || null, album: ld.inAlbum?.name || null, genre: ld.genre || null, releaseDate: ld.datePublished || null, artwork: ld.thumbnail?.url || html.match(/<meta property="og:image" content="([^"]+)"/)?.[1] || null, url: canonical, lyrics };
}

export default async function handler(req, res) {
  if (!(await requireUser(req, res))) return;
  const { q, id, slug } = req.query || {};
  try {
    if (id) { if (!/^\d{1,12}$/.test(id)) return fail(res, 400, 'ID tidak valid'); return send(res, 200, { ok: true, data: await detail(id, String(slug || 'song').replace(/[^a-z0-9-]/gi, '').slice(0, 80)) }); }
    if (!q || !String(q).trim()) return fail(res, 400, 'Parameter q wajib diisi');
    send(res, 200, { ok: true, data: await search(String(q).slice(0, 100)) });
  } catch (e) { fail(res, 502, e.message); }
}

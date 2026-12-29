import { send, requireUser, tfetch, UA } from './_util.js';

const UP = [
  ['phone', 'Spek HP (carisinyal.com)', 'https://carisinyal.com/'],
  ['ytdl', 'YouTube Downloader (siputzx)', 'https://youtubedl.siputzx.my.id/'],
  ['amfinder', 'Cari Link AM (amfinder)', 'https://amfinder.web.id/'],
  ['removebg', 'Hapus Background', 'https://background-remover.com/'],
  ['shazam', 'Shazam Lirik', 'https://www.shazam.com/services/musickit/validate'],
  ['tiktok', 'TikTok Stalker', 'https://www.tiktok.com/@tiktok'],
  ['quillbot', 'AI Chat QuillBot', 'https://quillbot.com/'],
  ['pinterest', 'Pinterest', 'https://www.pinterest.com/'],
  ['idx', 'Saham IDX (Yahoo)', 'https://query1.finance.yahoo.com/v8/finance/chart/%5EJKSE?range=1d&interval=5m'],
  ['komik', 'Komik Vyntex', 'https://komik.vyntex.my.id/api/safe/home'],
  ['fizzo', 'Fizzo', 'https://www.fizzo.org/'],
  ['konmik', 'KonKon Novel', 'https://api.konkon.id/api/novel/sakuranovel/popular'],
  ['dracinema', 'Dracinema', 'https://www.dracinema.com/rss.xml'],
  ['ytultra', 'YouTubeUltra', 'https://youtubeultra.com/api/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ'],
  ['creen', 'Creen AI', 'https://www.creen.ai/'],
  ['oploverz', 'Oploverz', 'https://oploverz.xin/'],
  ['jay', 'Jay API', 'https://api-cloud.my.id/'],
  ['spotify', 'Info Spotify', 'https://open.spotify.com/oembed?url=https%3A%2F%2Fopen.spotify.com%2Ftrack%2F4cOdK2wGLETKBW3PvgPWqT'],
];

async function probe([id, label, url]) {
  const t0 = Date.now();
  try {
    const r = await tfetch(url, { headers: { 'user-agent': UA, accept: 'text/html,*/*' }, redirect: 'follow' }, 7000);
    let ok = r.status < 400, note = `HTTP ${r.status}`;
    if (id === 'shazam') { ok = ok && !!r.headers.get('x-shz-validation'); if (!ok) note += ' (token tidak diberikan)'; }
    if (id === 'tiktok') { const h = await r.text(); ok = ok && /UNIVERSAL_DATA_FOR_REHYDRATION|SIGI_STATE/.test(h); if (!ok) note += ' (diblokir / format berubah)'; }
    if (r.status === 403 || r.status === 429) note += ' — kemungkinan memblokir server Vercel';
    return { id, label, ok, note, ms: Date.now() - t0 };
  } catch (e) { return { id, label, ok: false, note: e.name === 'AbortError' ? 'Timeout (tidak merespons)' : 'Tidak bisa terhubung', ms: 0 }; }
}

export default async function handler(req, res) {
  if (!(await requireUser(req, res, { limit: 6 }))) return;
  const upstream = await Promise.all(UP.map(probe));
  const e = process.env;
  send(res, 200, { ok: true, env: { supabase: !!(e.SUPABASE_URL && e.SUPABASE_ANON_KEY), cloudinary: !!(e.CLOUDINARY_CLOUD_NAME && e.CLOUDINARY_API_KEY && e.CLOUDINARY_API_SECRET), turnstile: !!e.TURNSTILE_SITE_KEY, firebase: !!e.FIREBASE_CONFIG }, upstream });
}

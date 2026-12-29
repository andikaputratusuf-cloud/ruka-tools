// Satu fungsi serverless untuk banyak tools (hemat kuota 12 fungsi paket Hobby Vercel).
// Panggil: /api/hub?a=<aksi>&...  — semua aksi wajib login.
// Kredit sumber: Preset Finder (Zyro), YouTubeUltra/IDX/Pinterest/Komik Vyntex/Fizzo/KonMik/Creen (Rin imup),
// Dracinema/FreeReels (Rizky Muhammad Yusuf). Dipakai ulang sebagai tools web dengan penyesuaian.
import { randomBytes, randomUUID } from 'node:crypto';
import { send, fail, UA, tfetch, requireUser } from './_util.js';

export const config = { maxDuration: 60 };

const UA_D = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36';
const E = (m, status = 502) => Object.assign(new Error(m), { status });
const S = (v, n = 200) => String(v ?? '').trim().slice(0, n);
const N = (v, d, max) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(max, Math.max(1, n)) : d; };
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const clean = v => String(v || '').replace(/\s+/g, ' ').trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dec = s => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
const txt = h => dec(String(h || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

async function getJson(url, { headers = {}, ms = 20000, method = 'GET', body, name = 'Server sumber' } = {}) {
  let r;
  try { r = await tfetch(url, { method, headers: { 'user-agent': UA, accept: 'application/json', ...headers }, body }, ms); }
  catch (e) { throw E(e.name === 'AbortError' ? `${name} tidak merespons (timeout).` : `${name} tidak bisa dihubungi.`); }
  if (r.status === 403 || r.status === 429) throw E(`${name} menolak permintaan (HTTP ${r.status}). Kemungkinan memblokir server Vercel.`);
  if (!r.ok) throw E(`${name} membalas HTTP ${r.status}.`);
  try { return await r.json(); } catch { throw E(`${name} mengirim data yang tidak valid.`); }
}
async function getText(url, { headers = {}, ms = 20000, name = 'Server sumber' } = {}) {
  let r;
  try { r = await tfetch(url, { headers: { 'user-agent': UA, ...headers } }, ms); }
  catch (e) { throw E(e.name === 'AbortError' ? `${name} tidak merespons (timeout).` : `${name} tidak bisa dihubungi.`); }
  return { status: r.status, text: await r.text(), url: r.url, headers: r.headers };
}

/* ============================ PINTEREST ============================ */
const PIN = 'https://www.pinterest.com';
let pinSess = null;
async function pinSession(force) {
  if (pinSess && !force && Date.now() - pinSess.t < 600000) return pinSess;
  const r = await tfetch(PIN + '/', { headers: { 'user-agent': UA_D, accept: 'text/html', 'accept-language': 'id-ID,id;q=0.9,en;q=0.8' } }, 15000).catch(() => null);
  if (!r) throw E('Pinterest tidak bisa dihubungi.');
  const ck = (r.headers.getSetCookie?.() || []).map(c => c.split(';')[0]);
  const csrf = (ck.find(c => c.startsWith('csrftoken=')) || '').slice(10);
  if (!csrf) throw E('Pinterest tidak memberi sesi (server Vercel kemungkinan diblokir).');
  return (pinSess = { cookie: ck.join('; '), csrf, t: Date.now() });
}
async function pinRes(name, sourceUrl, options, handler) {
  for (let i = 0; i < 2; i++) {
    const s = await pinSession(i > 0);
    const data = encodeURIComponent(JSON.stringify({ options, context: {} }));
    const r = await tfetch(`${PIN}/resource/${name}/get/?source_url=${encodeURIComponent(sourceUrl)}&data=${data}`, { headers: { 'user-agent': UA_D, accept: 'application/json', cookie: s.cookie, 'x-csrftoken': s.csrf, 'x-requested-with': 'XMLHttpRequest', 'x-pinterest-pws-handler': handler, referer: PIN + sourceUrl } }, 20000).catch(() => null);
    if (!r) throw E('Pinterest tidak merespons.');
    if (r.status === 403 && i === 0) { pinSess = null; continue; }
    const j = await r.json().catch(() => null);
    if (!r.ok || !j?.resource_response) throw E(`Pinterest membalas HTTP ${r.status}.`);
    if (j.resource_response.status !== 'success') throw E(j.resource_response.error?.message || 'Pinterest menolak permintaan.');
    return j.resource_response;
  }
  throw E('Pinterest menolak permintaan.');
}
function mapPin(p) {
  const im = p.images || {}; const orig = im.orig || im['736x'] || im['474x'] || {};
  const vids = Object.values(p.videos?.video_list || {}).filter(v => v?.url);
  const mp4 = vids.filter(v => /\.mp4(\?|$)/.test(v.url)).sort((a, b) => (b.width || 0) - (a.width || 0))[0];
  return {
    id: String(p.id || ''), type: vids.length ? 'video' : 'image', title: clean(p.title || p.grid_title || p.auto_alt_text || ''),
    description: clean(p.description), thumb: (im['474x'] || im['236x'] || orig).url || '', image: orig.url || '',
    w: orig.width || null, h: orig.height || null, download: mp4?.url || vids[0]?.url || orig.url || '', format: mp4 ? 'mp4' : vids[0] ? 'hls' : 'image',
    url: /^\d+$/.test(String(p.id || '')) ? `${PIN}/pin/${p.id}/` : '', link: p.link || '', pinner: p.pinner?.username || '',
  };
}
async function pinSearch(q) {
  const query = S(q.q, 120); if (!query) throw E('Isi kata kunci.', 400);
  const type = ['image', 'video'].includes(q.type) ? q.type : 'all'; const scope = type === 'video' ? 'videos' : 'pins';
  const rr = await pinRes('BaseSearchResource', `/search/${scope}/?q=${encodeURIComponent(query)}`, { query, scope, bookmarks: q.bm ? [S(q.bm, 2000)] : [], page_size: 24, redux_normalize_feed: true }, 'www/search/[scope].js');
  let pins = (rr.data?.results || []).filter(r => r.type === 'pin').map(mapPin);
  if (type !== 'all') pins = pins.filter(p => p.type === type);
  if (!pins.length) throw E(`Tidak ada hasil untuk "${query}".`, 404);
  const bm = rr.bookmark && !String(rr.bookmark).startsWith('-end-') ? rr.bookmark : '';
  return { pins, next: bm };
}
async function pinDetail(q) {
  let t = S(q.id, 300), id = /^\d{8,}$/.test(t) ? t : (t.match(/pin\/(?:[^/?#]*--)?(\d{8,})/) || t.match(/--(\d{8,})/) || [])[1];
  if (!id && /^https?:\/\/pin\.it\//i.test(t)) {
    const r = await tfetch(t, { headers: { 'user-agent': UA_D }, redirect: 'follow' }, 12000).catch(() => null);
    id = (r?.url || '').match(/pin\/(?:[^/?#]*--)?(\d{8,})/)?.[1];
  }
  if (!id) throw E('Masukkan link pin Pinterest atau ID pin.', 400);
  const rr = await pinRes('PinResource', `/pin/${id}/`, { id, field_set_key: 'detailed' }, 'www/pin/[id].js');
  if (!rr.data?.id) throw E('Pin tidak ditemukan.', 404);
  return { pin: mapPin(rr.data) };
}

/* ============================ YOUTUBE ULTRA ============================ */
const YT = 'https://youtubeultra.com';
const ytHead = { 'accept-language': 'id-ID,id;q=0.9', origin: YT, referer: YT + '/id/' };
function ytId(input) {
  const raw = S(input, 300); if (/^[\w-]{11}$/.test(raw)) return raw;
  try {
    const u = new URL(raw); const h = u.hostname.replace(/^www\.|^m\.|^music\./, ''); let id;
    if (h === 'youtu.be') id = u.pathname.split('/')[1];
    else if (h === 'youtube.com') id = u.pathname === '/watch' ? u.searchParams.get('v') : (u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/) || [])[1];
    if (/^[\w-]{11}$/.test(id || '')) return id;
  } catch { /* abaikan */ }
  throw E('Link YouTube tidak valid.', 400);
}
async function ytInfo(q) {
  const id = ytId(q.url);
  const j = await getJson(`${YT}/api/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`, { headers: ytHead, name: 'YouTubeUltra' });
  if (!j.ok || !j.data) throw E(j.message || 'Video tidak ditemukan.', 404);
  return { id, title: j.data.title, channel: j.data.authorName, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
}
async function ytDownload(q) {
  const id = ytId(q.url);
  const format = ['mp4', 'mp3', 'm4a', 'webm'].includes(q.format) ? q.format : 'mp4';
  const quality = ['144', '240', '360', '480', '720', '1080', 'best'].includes(q.quality) ? q.quality : 'best';
  const start = await tfetch(YT + '/api/download/jobs', { method: 'POST', headers: { 'user-agent': UA, 'content-type': 'application/json', accept: 'application/json', ...ytHead }, body: JSON.stringify({ videoId: id, format, quality }) }, 20000).catch(() => null);
  if (!start) throw E('YouTubeUltra tidak merespons.');
  let job = await start.json().catch(() => null);
  if (!start.ok || !job?.id) throw E(job?.message || `YouTubeUltra membalas HTTP ${start.status}.`);
  const deadline = Date.now() + 42000; let cur = job.id;
  while (job.state === 'preparing') {
    if (Date.now() > deadline) throw E('Proses terlalu lama (>40 detik). Coba kualitas lebih rendah.');
    await sleep(2000);
    job = await getJson(`${YT}/api/download/jobs/${encodeURIComponent(cur)}`, { headers: { ...ytHead, 'cache-control': 'no-cache' }, name: 'YouTubeUltra' });
    if (job.id) cur = job.id;
  }
  if (job.state !== 'ready') throw E(job.message || `Gagal memproses (${job.state}).`);
  const proxy = `${YT}/api/download/jobs/${encodeURIComponent(job.id)}/file`;
  let url = proxy;
  try { // ikuti redirect resmi untuk mendapat link file langsung
    let cu = proxy;
    for (let i = 0; i < 4; i++) {
      const r = await tfetch(cu, { redirect: 'manual', headers: { 'user-agent': UA, range: 'bytes=0-15' } }, 12000);
      if ([301, 302, 303, 307, 308].includes(r.status) && r.headers.get('location')) { cu = new URL(r.headers.get('location'), cu).toString(); if (!/^https:\/\/(?:ytx\.)?youtubeultra\.com\//i.test(cu)) { url = cu; break; } continue; }
      break;
    }
  } catch { /* pakai link proxy */ }
  const m = job.metadata || {};
  return { id, title: m.title || '', channel: m.channel || '', duration: m.duration || null, quality: job.quality || '', ext: job.extension || format, url, note: job.message || '' };
}

/* ============================ SAHAM IDX (Yahoo Finance) ============================ */
const YH = ['https://query2.finance.yahoo.com', 'https://query1.finance.yahoo.com'];
const YH_H = { 'user-agent': UA_D, 'accept-language': 'id-ID,id;q=0.9,en;q=0.8' };
const RANGES = { '1d': '5m', '5d': '15m', '1mo': '1d', '6mo': '1d', ytd: '1d', '1y': '1wk', '5y': '1mo' };
const IDX_INDEXES = [['^JKSE', 'IHSG'], ['^JKLQ45', 'LQ45'], ['^JKMBX', 'Main Board'], ['^JKDBX', 'Dev. Board']];
async function yhGet(path, headers = {}, init = {}) {
  let last;
  for (const h of YH) {
    try { const r = await tfetch(h + path, { headers: { ...YH_H, ...headers }, ...init }, 15000); if (r.status < 500 && r.status !== 429) return r; last = r; } catch { /* coba host lain */ }
  }
  if (last) return last; throw E('Yahoo Finance tidak bisa dihubungi.');
}
let ySess = null;
async function ySession(force) {
  if (ySess && !force) return ySess;
  const fc = await tfetch('https://fc.yahoo.com', { headers: YH_H }, 10000).catch(() => null);
  const jar = (fc?.headers.getSetCookie?.() || []).map(c => c.split(';')[0]).join('; ');
  const r = await yhGet('/v1/test/getcrumb', { cookie: jar });
  const crumb = (await r.text()).trim();
  if (r.status !== 200 || !crumb || crumb.length > 40) throw E('Yahoo menolak sesi (crumb). Coba lagi nanti.');
  return (ySess = { jar, crumb });
}
const yhNorm = s => { const r = S(s, 20).toUpperCase(); if (!r) return ''; if (['IHSG', 'JKSE', 'COMPOSITE'].includes(r)) return '^JKSE'; if (r.startsWith('^') || r.endsWith('.JK')) return r; return /^[A-Z0-9]{2,6}$/.test(r) ? r + '.JK' : r; };
async function yhChart(sym, range) {
  const r = await yhGet(`/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${RANGES[range]}&includePrePost=false`);
  const j = await r.json().catch(() => null); const res = j?.chart?.result?.[0];
  if (!res?.meta) throw E(r.status === 404 ? `Saham "${sym}" tidak ditemukan.` : `Data ${sym} tidak tersedia.`, r.status === 404 ? 404 : 502);
  const q = res.indicators?.quote?.[0] || {}; const ts = res.timestamp || [];
  const pts = []; ts.forEach((t, i) => { if (typeof q.close?.[i] === 'number') pts.push([t, +q.close[i].toFixed(2)]); });
  return { meta: res.meta, pts };
}
const yhQuote = (m, name) => {
  const price = num(m.regularMarketPrice), prev = num(m.previousClose || m.chartPreviousClose);
  return { symbol: m.symbol, code: String(m.symbol).replace(/\.JK$/, ''), name: name || m.longName || m.shortName || m.symbol, currency: m.currency || 'IDR', price, change: +(price - prev).toFixed(2), pct: prev ? +(((price - prev) / prev) * 100).toFixed(2) : 0, high: num(m.regularMarketDayHigh), low: num(m.regularMarketDayLow), vol: num(m.regularMarketVolume), hi52: num(m.fiftyTwoWeekHigh), lo52: num(m.fiftyTwoWeekLow), prev, time: m.regularMarketTime || null };
};
async function idxIndices() {
  const out = await Promise.all(IDX_INDEXES.map(async ([s, n]) => { try { const c = await yhChart(s, '1d'); return { ...yhQuote(c.meta, n), spark: c.pts.filter((_, i) => i % 3 === 0).map(p => p[1]) }; } catch { return { symbol: s, name: n, price: 0, error: true }; } }));
  if (out.every(x => x.error)) throw E('Data indeks tidak tersedia (Yahoo Finance memblokir atau pasar sedang tutup).');
  return { items: out };
}
async function idxStock(q) {
  const sym = yhNorm(q.s); if (!sym) throw E('Isi kode saham, mis. BBCA.', 400);
  const range = RANGES[q.range] ? q.range : '1mo';
  const [d, c] = await Promise.all([yhChart(sym, '1d'), range === '1d' ? null : yhChart(sym, range)]);
  const chart = c || d;
  const closes = chart.pts.map(p => p[1]); const first = closes[0] || 0, last = closes[closes.length - 1] || 0;
  return { quote: yhQuote(d.meta), range, pts: chart.pts.length > 120 ? chart.pts.filter((_, i) => i % Math.ceil(chart.pts.length / 120) === 0) : chart.pts, perf: { first, last, pct: first ? +(((last - first) / first) * 100).toFixed(2) : 0, hi: closes.length ? Math.max(...closes) : 0, lo: closes.length ? Math.min(...closes) : 0 } };
}
async function idxSearch(q) {
  const k = S(q.q, 60); if (!k) throw E('Isi kata kunci.', 400);
  const r = await yhGet(`/v1/finance/search?q=${encodeURIComponent(k)}&quotesCount=20&newsCount=0`); const j = await r.json().catch(() => null);
  const items = (j?.quotes || []).filter(x => x.exchange === 'JKT' || /\.JK$|^\^JK/.test(x.symbol || '')).map(x => ({ symbol: x.symbol, code: String(x.symbol).replace(/\.JK$/, ''), name: x.longname || x.shortname || '', sector: x.sectorDisp || x.sector || '' }));
  if (!items.length) throw E(`Saham IDX "${k}" tidak ditemukan.`, 404);
  return { items };
}
async function idxTop(q) {
  const sorts = { gainers: ['percentchange', 'DESC'], losers: ['percentchange', 'ASC'], volume: ['dayvolume', 'DESC'], marketcap: ['intradaymarketcap', 'DESC'] };
  const kind = sorts[q.kind] ? q.kind : 'gainers';
  for (let i = 0; i < 2; i++) {
    const s = await ySession(i > 0);
    const r = await yhGet(`/v1/finance/screener?crumb=${encodeURIComponent(s.crumb)}&formatted=false&lang=en-US&region=ID`, { cookie: s.jar, 'content-type': 'application/json' }, { method: 'POST', body: JSON.stringify({ size: 15, offset: 0, sortField: sorts[kind][0], sortType: sorts[kind][1], quoteType: 'EQUITY', query: { operator: 'AND', operands: [{ operator: 'EQ', operands: ['region', 'id'] }] }, userId: '', userIdType: 'guid' }) });
    if (r.status === 401 && i === 0) { ySess = null; continue; }
    if (r.status !== 200) throw E(`Screener Yahoo membalas HTTP ${r.status}.`);
    const quotes = (await r.json().catch(() => null))?.finance?.result?.[0]?.quotes || [];
    if (!quotes.length) throw E('Daftar kosong.');
    return { kind, items: quotes.map(x => ({ symbol: x.symbol, code: String(x.symbol).replace(/\.JK$/, ''), name: x.longName || x.shortName || '', price: num(x.regularMarketPrice), pct: +num(x.regularMarketChangePercent).toFixed(2), vol: num(x.regularMarketVolume), mcap: num(x.marketCap) })) };
  }
  throw E('Gagal mengambil daftar.');
}

/* ============================ KOMIK (Vyntex) ============================ */
const KV = 'https://komik.vyntex.my.id';
const kvApi = async p => { const j = await getJson(KV + p, { headers: { referer: KV + '/' }, name: 'Komik Vyntex' }); if (j.error) throw E(String(j.error)); return j; };
function kvSlug(item) {
  const url = String(item.url || ''); const last = decodeURIComponent(url.split('/').filter(Boolean).pop() || '');
  if (url.startsWith('/komik/')) return last;
  if (item.source === 'soulscans' && item.slug) return 'ss-' + item.slug;
  if (item.source === 'keikomik' && item.slug) return 'kei-' + item.slug;
  if (item.source === 'klankomik' && item.slug) return 'kk-' + item.slug;
  return item.slug || last;
}
const kvCards = a => (Array.isArray(a) ? a : []).filter(x => x?.title && !x.isAdult && !['komiktap', 'manhwadesu'].includes(String(x.source || '').toLowerCase())).map(x => ({ title: x.title, slug: kvSlug(x), image: x.image || '', sub: [String(x.chapter || '').replace(/(\d+)\.00\b/g, '$1'), x.type, x.rating && '★' + x.rating].filter(Boolean).join(' · ') })).filter(x => x.slug);
async function komikHome() { const d = await kvApi('/api/safe/home'); return { popular: kvCards(d.popular), latest: kvCards(d.latest) }; }
async function komikSearch(q) { const k = S(q.q, 80); if (!k) throw E('Isi kata kunci.', 400); const d = await kvApi('/api/safe/search?q=' + encodeURIComponent(k)); const items = kvCards(d.results).slice(0, 30); if (!items.length) throw E(`"${k}" tidak ditemukan.`, 404); return { items }; }
async function komikDetail(q) {
  let slug = S(q.slug, 200).replace(/^\/+|\/+$/g, ''); if (!/^[a-z0-9][a-z0-9._-]*$/i.test(slug)) throw E('Slug tidak valid.', 400);
  const api = slug.startsWith('ss-') ? slug.slice(3) : slug.startsWith('kl-') ? 'kk-' + slug.slice(3) : slug;
  const d = await kvApi('/api/safe/comic/' + encodeURIComponent(api)); if (!d.title) throw E('Komik tidak ditemukan.', 404);
  const route = d.source === 'keikomik' ? 'kei-' + (d.slug || api) : d.source === 'klankomik' ? 'kk-' + (d.slug || api) : d.source === 'soulscans' ? 'ss-' + (d.slug || api) : d.slug || api;
  const chs = Array.isArray(d.chapters) ? d.chapters : [];
  return { title: d.title, image: d.image || '', synopsis: d.synopsis || '', genres: d.genres || [], rating: d.rating || '', info: d.info || {}, url: `${KV}/komik/${encodeURIComponent(route)}`, total: chs.length, chapters: chs.slice(0, 150).map(c => ({ title: c.title, date: c.date || '', url: `${KV}/baca/${encodeURIComponent(route)}/${encodeURIComponent(c.slug)}` })) };
}

/* ============================ NOVEL (Fizzo + KonMik/SakuraNovel) ============================ */
const FZ = 'https://www.fizzo.org';
async function novelFizzo(q) {
  const t = S(q.id, 300); const bid = /^\d{10,}$/.test(t) ? t : (t.match(/[?&]bid=(\d{10,})/) || t.match(/book_id=(\d{10,})/) || [])[1];
  if (!bid) throw E('Masukkan link share Fizzo atau book id (angka panjang).', 400);
  const j = await getJson(`${FZ}/i18n_novel/book/land_page_info/v:version/?book_id=${bid}&aid=4171`, { headers: { referer: `${FZ}/page/share/?bid=${bid}` }, name: 'Fizzo' });
  const d = j?.data; if (j?.code !== 0 || !d?.book_name) throw E('Novel tidak ditemukan.', 404);
  let cats = []; try { cats = JSON.parse(d.category_info || '[]').map(x => x.Name).filter(Boolean); } catch { /* kosong */ }
  return { title: d.book_name, author: d.author || '', synopsis: clean(d.abstract), cover: d.thumb_url || '', genres: cats, chapters: (d.title_list || []).filter(Boolean), url: `${FZ}/page/share/?bid=${bid}&isNew=1&language=id&region=ID` };
}
const KK = 'https://api.konkon.id/api';
const kkItems = d => (Array.isArray(d) ? d : d?.data || d?.results || d?.items || []);
const kkMap = x => ({ title: x.title || x.name || x.judul || '', image: x.image || x.cover || x.thumbnail || x.thumb || x.poster || '', sub: [x.chapter || x.latest_chapter || x.latestChapter, x.type, x.rating && '★' + x.rating, x.status].filter(Boolean).join(' · '), url: x.url || x.link || x.href || '' });
async function novelKonmik(q) {
  const kind = ['latest', 'popular', 'search', 'originals'].includes(q.kind) ? q.kind : 'popular';
  const path = kind === 'originals' ? '/originals' : kind === 'search' ? '/novel/sakuranovel/search?q=' + encodeURIComponent(S(q.q, 80)) : `/novel/sakuranovel/${kind}`;
  if (kind === 'search' && !S(q.q)) throw E('Isi kata kunci.', 400);
  const items = kkItems(await getJson(KK + path, { name: 'KonKon' })).map(kkMap).filter(x => x.title);
  if (!items.length) throw E('Hasil kosong.', 404);
  return { items: items.slice(0, 40) };
}

/* ============================ DRAMA (Dracinema + FreeReels) ============================ */
const DC = 'https://www.dracinema.com';
const dcCache = new Map();
async function dcGet(path) {
  const c = dcCache.get(path); if (c && Date.now() - c.t < 300000) return c.d;
  const r = await getText(DC + path, { headers: { accept: 'text/html,application/xhtml+xml,application/json,*/*', referer: DC + '/' }, name: 'Dracinema' });
  if (r.status === 403) throw E('Dracinema memblokir server (HTTP 403 dari Cloudflare).');
  if (r.status !== 200) throw E(`Dracinema membalas HTTP ${r.status}.`, r.status === 404 ? 404 : 502);
  dcCache.set(path, { t: Date.now(), d: r.text }); if (dcCache.size > 30) dcCache.clear();
  return r.text;
}
const dcCard = j => ({ title: j.judul, image: (j.poster || '').split('?')[0], sub: [j.totalEpisode && j.totalEpisode + ' episode', (j.genre || []).slice(0, 2).join(', ')].filter(Boolean).join(' · '), desc: j.sinopsis || '', url: `${DC}/movie/${j.slug}` });
function dcCards(html) {
  const out = [], seen = new Set(); const re = /href="\/movie\/([^"]+)"[^>]*>([\s\S]*?)<\/a>/g; let m;
  while ((m = re.exec(html))) { const slug = dec(m[1]); if (seen.has(slug)) continue; const alt = m[2].match(/alt="([^"]*)"/); const src = m[2].match(/src="(https:\/\/image\.dracinema\.com\/[^"]+)"/); const judul = alt ? dec(alt[1]).trim() : ''; if (!judul || judul === 'Detail Info') continue; seen.add(slug); out.push(dcCard({ slug, judul, poster: src?.[1] })); }
  return out;
}
async function dcRss() {
  const xml = await dcGet('/rss.xml');
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
    const tag = t => { const x = m[1].match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)); return x ? txt(x[1].replace(/<!\[CDATA\[|\]\]>/g, '')) : ''; };
    const slug = tag('link').split('/movie/')[1] || ''; const raw = tag('title'); const ep = raw.match(/Full\s+(\d+)\s+Episode/i);
    return dcCard({ slug, judul: raw.replace(/\s*(Sub Indo\s*)?Full\s+\d+\s+Episode\s*$/i, '').trim(), sinopsis: tag('description'), totalEpisode: ep ? +ep[1] : null });
  }).filter(x => x.url !== DC + '/movie/');
}
async function dramaDc(q) {
  const kind = ['terbaru', 'populer', 'cari'].includes(q.kind) ? q.kind : 'terbaru'; let items = [];
  if (kind === 'terbaru') {
    items = await dcRss();
    const poster = new Map(); try { for (const c of dcCards(await dcGet('/collections'))) poster.set(c.url, c.image); } catch { /* poster pelengkap */ }
    items = items.slice(0, 40).map(x => ({ ...x, image: x.image || poster.get(x.url) || '' }));
  } else if (kind === 'populer') {
    const h = await dcGet('/'); const i = h.indexOf('Pilihan drama populer'); const j = h.indexOf('Baru ditambahkan', i);
    items = dcCards(i >= 0 ? h.slice(i, j > i ? j : undefined) : h).slice(0, 40);
  } else {
    const k = S(q.q, 80); if (!k) throw E('Isi kata kunci.', 400);
    const r = await tfetch(`${DC}/api/search?keyword=${encodeURIComponent(k)}&page=1`, { headers: { 'user-agent': UA, accept: 'application/json', referer: DC + '/' } }, 15000).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    if (j && Array.isArray(j.data) && j.data.length) items = j.data.slice(0, 40).map(x => { const id = x.originalBookId || x.movieId; const judul = x.bookName || x.title; return { title: judul, image: String(x.cover || '').split('?')[0], sub: '', desc: x.introduction || x.description || '', url: `${DC}/movie/${judul.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}-${id}` }; });
    else { const key = k.toLowerCase(); const all = [...await dcRss().catch(() => []), ...dcCards(await dcGet('/collections').catch(() => ''))]; const seen = new Set(); items = all.filter(x => x.title.toLowerCase().includes(key) && !seen.has(x.url) && seen.add(x.url)).slice(0, 40); }
  }
  if (!items.length) throw E('Tidak ada drama ditemukan.', 404);
  return { items };
}
const FR = 'https://apiv2.free-reels.com/frv2-api';
async function dramaFr(q) {
  const t = S(q.id, 300); const id = (t.match(/(?:series_id|id)=([\w-]{6,})/) || t.match(/\/episode\/([\w-]{6,})/) || [])[1] || (/^[\w-]{6,}$/.test(t) ? t : '');
  if (!id) throw E('Masukkan ID drama atau link share FreeReels.', 400);
  const j = await getJson(`${FR}/drama/share/series_info?series_id=${encodeURIComponent(id)}&lang=id`, { headers: { 'app-name': 'com.freereels.app', device: 'web', 'app-version': '1.0.0', language: 'id', country: 'ID' }, name: 'FreeReels' });
  if (j.code !== 200) throw E(j.code === 404 ? 'Drama tidak ditemukan.' : `FreeReels membalas code ${j.code}: ${j.message || 'error'}`, j.code === 404 ? 404 : 502);
  const s = j.data?.series_info || {}; if (!s.id) throw E('Drama tidak ditemukan.', 404);
  const eps = (s.episode_list || []).map((e, i) => ({ no: e.index ?? i + 1, stream: e.external_audio_h264_m3u8 || e.m3u8_url || e.video_url || e.external_audio_h265_m3u8 || '', duration: e.duration || null, subs: (e.subtitle_list || []).map(x => ({ lang: x.display_name || x.language, url: x.subtitle })).filter(x => x.url) }));
  return { title: s.name || '', synopsis: s.desc || '', cover: s.cover || '', total: s.episode_count ?? eps.length, tags: s.content_tags || s.series_tag || [], views: s.view_count ?? null, episodes: eps, url: 'https://free-reels.com/detail?id=' + id };
}

/* ============================ CREEN AI (katalog prompt) ============================ */
const CR = 'https://www.creen.ai'; let crTok = '';
async function crToken() {
  if (crTok) return crTok;
  const h = { 'user-agent': UA, 'content-type': 'application/json', accept: 'application/json', referer: CR + '/create' };
  const g = await getJson(CR + '/api/auth/createGuest', { method: 'POST', headers: h, body: '{}', name: 'Creen' });
  if (g.code !== '200' || !g.data) throw E('Creen menolak sesi tamu.');
  const l = await getJson(CR + '/api/auth/loginByGuest', { method: 'POST', headers: h, body: JSON.stringify(g.data), name: 'Creen' });
  if (l.code !== '200' || !l.data?.idToken) throw E('Login tamu Creen gagal.');
  return (crTok = l.data.idToken);
}
async function crApi(path) {
  for (let i = 0; i < 2; i++) {
    const j = await getJson(CR + path, { headers: { 'x-auth-token': await crToken(), referer: CR + '/' }, name: 'Creen' }).catch(e => { if (i === 0) { crTok = ''; return null; } throw e; });
    if (!j) continue;
    if (j.code !== '200') { if (i === 0) { crTok = ''; continue; } throw E(j.msg || `Creen code ${j.code}`); }
    return j.data;
  }
  throw E('Creen gagal diakses.');
}
const crTpl = t => ({ id: t.id, title: t.title || t.capTitle || '', prompt: t.prompt || '', image: t.previewImage || t.resultImage || '', video: t.resultVideo || '', model: t.modelTitle || t.modelName || '' });
async function creenInspire(q) {
  const kind = ['image', 'video', 'trending'].includes(q.kind) ? q.kind : 'image'; const page = N(q.page, 1, 50); let items;
  if (kind === 'trending') {
    const d = await crApi(`/api/aiExplore/categories/page?pageNo=${page}&pageSize=6&isTrending=true`);
    items = (d?.records || []).flatMap(c => (c.templates || []).map(crTpl));
  } else {
    const d = await crApi(`/api/home/${kind === 'video' ? 'aiVideoInspirationWall' : 'aiImageInspirationWall'}?pageNo=${page}&pageSize=18`);
    items = (d?.records || []).map(crTpl);
  }
  items = items.filter(x => x.image || x.video);
  if (!items.length) throw E('Tidak ada konten pada halaman ini.', 404);
  return { items, page };
}

/* ============================ PRESET FINDER (TikTok → link preset Alight Motion) ============================ */
// Dasar logika: "Preset Finder TikTok" oleh Zyro (kredit dipertahankan).
const TT_HOST = 'api16-normal-useast5.tiktokv.us'; const TT_CODE = '440103', TT_NAME = '44.1.3';
const TT_UA = `com.zhiliaoapp.musically/202${TT_CODE}0 (Linux; U; Android 14; id_ID; SM-S918B; Build/UP1A.231005.007;tt-ok/3.12.13.4)`;
const universal = html => { const m = String(html).match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>(.*?)<\/script>/s); if (!m) return null; try { return JSON.parse(m[1]).__DEFAULT_SCOPE__ || null; } catch { return null; } };
async function ttVideo(u) {
  let url = u;
  for (let i = 0; i < 3; i++) {
    const r = await tfetch(url, { headers: { 'user-agent': UA_D, 'accept-language': 'id-ID,id;q=0.9' }, redirect: 'follow' }, 15000).catch(() => null);
    if (!r) break;
    const item = universal(await r.text())?.['webapp.video-detail']?.itemInfo?.itemStruct;
    if (item) return { item, url: r.url.split('?')[0] };
    url = r.url.split('?')[0]; await sleep(500);
  }
  const m = url.match(/@([\w.]+)\/video\/(\d+)/);
  if (m) return { url, item: { id: m[2], desc: '', author: { uniqueId: m[1], nickname: m[1], signature: '' }, video: {}, stats: {} } };
  throw E('Video TikTok tidak ditemukan / privat / diblokir.', 404);
}
async function ttDevice() {
  const openudid = randomBytes(8).toString('hex');
  const body = { magic_tag: 'ss_app_log', header: { display_name: 'TikTok', update_version_code: +TT_CODE, manifest_version_code: +TT_CODE, aid: 1233, channel: 'googleplay', package: 'com.zhiliaoapp.musically', app_version: TT_NAME, version_code: +TT_CODE, sdk_version: '2.5.5.8', os: 'Android', os_version: '14', os_api: 34, device_model: 'SM-S918B', device_brand: 'samsung', device_manufacturer: 'samsung', cpu_abi: 'arm64-v8a', density_dpi: 420, resolution: '1080x2400', language: 'id', timezone: 7, access: 'wifi', openudid, clientudid: randomUUID(), google_aid: randomUUID(), region: 'ID', tz_name: 'Asia/Jakarta', tz_offset: 25200, app_name: 'musical_ly' }, _gen_time: Date.now() };
  const r = await tfetch(`https://${TT_HOST}/service/2/device_register/?aid=1233`, { method: 'POST', headers: { 'user-agent': TT_UA, 'content-type': 'application/json' }, body: JSON.stringify(body) }, 12000);
  const d = await r.json().catch(() => ({})); if (!d.install_id_str) throw new Error('device');
  return { iid: d.install_id_str, deviceId: d.device_id_str, openudid };
}
async function ttApi(path, params, dev) {
  const qs = new URLSearchParams({ ...params, aid: '1233', app_name: 'musical_ly', version_code: TT_CODE, version_name: TT_NAME, device_platform: 'android', os_version: '14', device_type: 'SM-S918B', language: 'id', region: 'ID', tz_name: 'Asia/Jakarta', iid: dev.iid, device_id: dev.deviceId, openudid: dev.openudid, update_version_code: TT_CODE, manifest_version_code: TT_CODE, channel: 'googleplay' });
  const r = await tfetch(`https://${TT_HOST}${path}?${qs}`, { headers: { 'user-agent': TT_UA } }, 12000);
  const d = await r.json().catch(() => ({})); if (d.status_code !== 0) throw new Error(d.status_msg || 'api');
  return d;
}
async function ttComments(vid, deadline) {
  let dev = null, first = null;
  for (let round = 0; round < 3 && !first && Date.now() < deadline; round++) {
    const res = await Promise.allSettled(Array.from({ length: 6 }, async () => { const d = await ttDevice(); const f = await ttApi('/aweme/v1/comment/list/', { aweme_id: vid, count: '50', cursor: '0' }, d); return { d, f }; }));
    const ok = res.find(x => x.status === 'fulfilled'); if (ok) { dev = ok.value.d; first = ok.value.f; } else await sleep(600);
  }
  if (!first) return { list: [], dev: null };
  const all = [...(first.comments || [])]; let cursor = String(first.cursor ?? all.length), more = first.has_more;
  for (let p = 1; p < 6 && more && Date.now() < deadline; p++) {
    const d = await ttApi('/aweme/v1/comment/list/', { aweme_id: vid, count: '50', cursor }, dev).catch(() => null);
    if (!d?.comments?.length) break; all.push(...d.comments); more = d.has_more; cursor = String(d.cursor ?? all.length);
  }
  const seen = new Set(); return { list: all.filter(c => !seen.has(c.cid) && seen.add(c.cid)), dev };
}
const LINK_RE = /(?:https?:\/\/)?(?:www\.)?(?:alight\.link|alightcreative\.com|drive\.google\.com|docs\.google\.com|mediafire\.com|mega\.nz|terabox\.com|1024terabox\.com|sfile\.mobi|linktr\.ee|beacons\.ai|lynk\.id|shopee\.co\.id)\/[^\s"'<>)\\]+/gi;
const links = t => t ? [...String(t).matchAll(LINK_RE)].map(m => { let u = m[0].replace(/[.,;!?]+$/, ''); return /^https?:\/\//i.test(u) ? u : 'https://' + u; }) : [];
const presetType = (u, t) => /alight\.link|alightcreative\.com/i.test(u) ? '5mb' : /drive\.google|docs\.google|mediafire|mega\.nz|terabox|sfile/i.test(u) ? 'xml' : /\bxml\b/i.test(t || '') ? 'xml' : /\b5\s?mb\b/i.test(t || '') ? '5mb' : 'link';
async function preset(q) {
  const t0 = Date.now(), deadline = t0 + 45000;
  const m = S(q.url, 400).match(/https?:\/\/[^\s"'<>)]+/i);
  if (!m || !/^https?:\/\/([a-z0-9-]+\.)*tiktok\.com\//i.test(m[0])) throw E('Isi link video TikTok yang valid.', 400);
  const { item, url } = await ttVideo(m[0]); const au = item.author || {}; const uid = au.uniqueId || '';
  const [bio, cm] = await Promise.all([
    tfetch('https://www.tiktok.com/@' + uid, { headers: { 'user-agent': UA_D, 'accept-language': 'id-ID,id;q=0.9' } }, 10000).then(async r => { const u = universal(await r.text())?.['webapp.user-detail']?.userInfo?.user; return { bio: u?.signature || '', link: u?.bioLink?.link || '' }; }).catch(() => ({ bio: '', link: '' })),
    ttComments(item.id, deadline),
  ]);
  const top = cm.list.slice().sort((a, b) => ((b.user?.unique_id === uid) - (a.user?.unique_id === uid)) || ((b.stick_position > 0) - (a.stick_position > 0))).slice(0, 12);
  const replies = cm.dev && Date.now() < deadline ? (await Promise.all(top.map(c => ttApi('/aweme/v1/comment/list/reply/', { aweme_id: item.id, comment_id: c.cid, count: '30', cursor: '0' }, cm.dev).then(d => d.comments || []).catch(() => [])))).flat() : [];
  const src = []; const add = (text, source, by, pinned) => { for (const l of links(text)) src.push({ type: presetType(l, text), url: l, source, byAuthor: by === uid, pinned: !!pinned, by: by ? '@' + by : '' }); };
  add(item.desc, 'deskripsi', uid); add(au.signature, 'bio', uid); add(bio.bio, 'bio', uid); if (bio.link) add(bio.link, 'bio-link', uid);
  cm.list.forEach(c => add(c.text, 'komentar', c.user?.unique_id, c.stick_position > 0)); replies.forEach(c => add(c.text, 'balasan', c.user?.unique_id));
  const seen = new Set();
  const presets = src.filter(p => !seen.has(p.url) && seen.add(p.url)).sort((a, b) => (b.byAuthor - a.byAuthor) || (b.pinned - a.pinned) || ((a.type === 'link') - (b.type === 'link')))
    .map(p => ({ ...p, title: p.type === '5mb' ? 'Preset Alight Motion 5MB' : p.type === 'xml' ? 'Preset XML Alight Motion' : 'Link pembuat video' }));
  return { video: { id: item.id, url, desc: item.desc || '', cover: item.video?.cover || item.video?.originCover || '' }, author: { id: uid, name: au.nickname || uid }, presets, scanned: { comments: cm.list.length, replies: replies.length }, ms: Date.now() - t0 };
}


/* ============================ ANIME (Oploverz — katalog, tautan ke situs resmi) ============================ */
const OP = 'https://oploverz.xin'; const opCache = new Map();
function opResolve(data) {
  const seen = new Map();
  const rs = i => {
    if (typeof i !== 'number') return i; if (seen.has(i)) return seen.get(i);
    const v = data[i];
    if (Array.isArray(v)) { const o = []; seen.set(i, o); for (const x of v) o.push(rs(x)); return o; }
    if (v && typeof v === 'object') { const o = {}; seen.set(i, o); for (const [k, x] of Object.entries(v)) o[k] = rs(x); return o; }
    return v;
  };
  return rs(0);
}
async function opData(path) {
  const c = opCache.get(path); if (c && Date.now() - c.t < 300000) return c.d;
  const r = await getText(`${OP}${path}/__data.json`, { headers: { referer: OP + '/', accept: 'application/json' }, name: 'Oploverz' });
  if (r.status === 403) throw E('Oploverz memblokir server (HTTP 403).');
  if (r.status !== 200) throw E(`Oploverz membalas HTTP ${r.status}.`, r.status === 404 ? 404 : 502);
  let j; try { j = JSON.parse(r.text); } catch { throw E('Format data Oploverz berubah.'); }
  const nodes = (j.nodes || []).filter(n => n.type === 'data' && n.data?.[0] && !('settings' in n.data[0]));
  if (!nodes.length) throw E('Data Oploverz tidak ditemukan.');
  const d = opResolve(nodes[nodes.length - 1].data); opCache.set(path, { t: Date.now(), d }); if (opCache.size > 20) opCache.clear();
  return d;
}
const opList = a => (Array.isArray(a) ? a : a?.data || []);
async function animeLatest() {
  const d = await opData('');
  const items = opList(d.latestEpisodes).map(e => ({ title: e.series?.title || e.title, slug: e.series?.slug, image: e.series?.poster || '', sub: 'Episode ' + e.episodeNumber, url: `${OP}/series/${e.series?.slug}/episode/${e.episodeNumber}` })).filter(x => x.slug && x.title);
  if (!items.length) throw E('Daftar kosong.', 404); return { items };
}
async function animeSearch(q) {
  const k = S(q.q, 80).toLowerCase(); if (!k) throw E('Isi kata kunci.', 400);
  const d = await opData('/series');
  const items = opList(d.allSeries).filter(x => x.title?.toLowerCase().includes(k) || x.slug?.includes(k.replace(/\s+/g, '-'))).slice(0, 40).map(x => ({ title: x.title, slug: x.slug, image: x.poster || '', sub: [x.type?.name || x.type, x.status].filter(Boolean).join(' · '), url: `${OP}/series/${x.slug}` }));
  if (!items.length) throw E(`"${S(q.q, 80)}" tidak ditemukan.`, 404); return { items };
}
async function animeSeries(q) {
  const slug = S(q.slug, 120); if (!/^[a-z0-9][a-z0-9-]*$/i.test(slug)) throw E('Slug tidak valid.', 400);
  const d = await opData('/series/' + slug); const s = d.series; if (!s?.title) throw E('Anime tidak ditemukan.', 404);
  const eps = (d.episodes || []).map(e => ({ n: Number(e.episodeNumber), title: e.title || '', url: `${OP}/series/${slug}/episode/${e.episodeNumber}` })).sort((a, b) => a.n - b.n);
  return { title: s.title, japanese: s.japaneseTitle || '', image: s.poster || '', status: s.status || '', type: s.type?.name || s.type || '', studio: s.studio?.name || s.studio || '', genres: (s.genres || []).map(g => g.name || g), description: String(s.description || '').replace(/^Nonton .*? Sub Indo\s*/i, '').trim(), url: `${OP}/series/${slug}`, episodes: eps };
}

/* ============================ JAY TOOLS (api-cloud.my.id) ============================ */
const JAY = 'https://api-cloud.my.id', NEXA = 'https://api.nexadev.my.id';
async function jayCall(base, path, params) {
  const qs = new URLSearchParams(params); if (process.env.JAY_API_KEY && base === JAY) qs.set('apikey', process.env.JAY_API_KEY);
  let r; try { r = await tfetch(`${base}${path}?${qs}`, { headers: { 'user-agent': UA, accept: '*/*' } }, 40000); } catch (e) { throw E(e.name === 'AbortError' ? 'Server tidak merespons (timeout).' : 'Server sumber tidak bisa dihubungi.'); }
  const type = (r.headers.get('content-type') || '').split(';')[0];
  if (/json|text/.test(type)) {
    const t = await r.text(); let b = {}; try { b = JSON.parse(t); } catch { /* bukan json */ }
    if (!r.ok || b.status === false || b.success === false) throw E(`${b.message || b.error || 'Permintaan gagal'} (HTTP ${r.status})`, r.status === 429 ? 429 : 502);
    return b.result !== undefined ? b.result : b.data !== undefined ? b.data : b;
  }
  if (!r.ok) throw E(`Server membalas HTTP ${r.status}.`);
  const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 3.2e6) throw E('Hasil terlalu besar untuk ditampilkan.');
  return { dataUrl: `data:${type || 'image/jpeg'};base64,${buf.toString('base64')}` };
}
const jayTempNew = () => jayCall(JAY, '/temporaryemail/tempmail', { action: 'new' });
const jayTempInbox = q => { const e = S(q.email, 120); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw E('Email tidak valid.', 400); return jayCall(JAY, '/temporaryemail/tempmail', { action: 'inbox', email: e }); };
const jayRoblox = q => { const u = S(q.u, 40).replace(/^@/, ''); if (!/^[\w.]{3,20}$/.test(u)) throw E('Username Roblox tidak valid.', 400); return jayCall(NEXA, '/api/roblox', { username: u }); };
const jayMl = q => { const id = S(q.id, 20), server = S(q.server, 10); if (!/^\d{5,14}$/.test(id) || !/^\d{3,8}$/.test(server)) throw E('Isi User ID dan Server ID (angka).', 400); return jayCall(JAY, '/stalk/mlstalk', { id, server }); };
const jayFf = q => { const uid = S(q.uid, 20); if (!/^\d{5,14}$/.test(uid)) throw E('UID Free Fire harus angka.', 400); return jayCall(JAY, '/stalk/freefire', { uid }); };
const jayTtdl = q => { const u = S(q.url, 400); if (!/^https?:\/\/([a-z0-9-]+\.)*tiktok\.com\//i.test(u)) throw E('Isi link TikTok yang valid.', 400); return jayCall(JAY, '/downloader/tiktok', { url: u }); };
const jayHd = q => { const u = S(q.url, 500); if (!/^https:\/\/res\.cloudinary\.com\//i.test(u) && !/^https:\/\//i.test(u)) throw E('Link gambar harus https.', 400); return jayCall(JAY, '/tools/hd2', { url: u }); };

/* ============================ DISPATCH ============================ */
const A = {
  pin_search: pinSearch, pin_detail: pinDetail, yt_info: ytInfo, yt_dl: ytDownload,
  idx_indices: idxIndices, idx_stock: idxStock, idx_search: idxSearch, idx_top: idxTop,
  komik_home: komikHome, komik_search: komikSearch, komik_detail: komikDetail,
  novel_fizzo: novelFizzo, novel_konmik: novelKonmik, drama_dc: dramaDc, drama_fr: dramaFr,
  creen: creenInspire, preset,
  anime_latest: animeLatest, anime_search: animeSearch, anime_series: animeSeries,
  jay_tempnew: jayTempNew, jay_tempinbox: jayTempInbox, jay_roblox: jayRoblox, jay_ml: jayMl, jay_ff: jayFf, jay_ttdl: jayTtdl, jay_hd: jayHd,
};

export default async function handler(req, res) {
  if (!(await requireUser(req, res, { limit: 40 }))) return;
  const q = req.query || {}; const fn = A[q.a];
  if (!fn) return fail(res, 400, 'Aksi tidak dikenal.');
  try { send(res, 200, { ok: true, data: await fn(q) }); }
  catch (e) { fail(res, e.status || 502, e.name === 'AbortError' ? 'Waktu habis (server sumber lambat).' : e.message || 'Terjadi kesalahan.'); }
}

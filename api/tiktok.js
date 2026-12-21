import { send, fail, requireUser, tfetch } from './_util.js';

const UA = 'Mozilla/5.0 (Linux; Android 13; SM-G998B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const clean = raw => { let v = String(raw || '').trim(); if (/^https?:\/\//i.test(v)) { try { const m = new URL(v).pathname.match(/@([^/?#]+)/); if (m) v = m[1]; } catch { /* abaikan */ } } return v.replace(/^@+/, '').trim(); };

function findUser(root, target) {
  const seen = new WeakSet(); let user = null, stats = null, region = null; const low = target.toLowerCase();
  (function walk(n) {
    if (!n || typeof n !== 'object' || seen.has(n)) return; seen.add(n);
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.userInfo?.user) { const u = n.userInfo.user; if (!user || String(u.uniqueId || '').toLowerCase() === low) { user = u; stats = n.userInfo.stats || n.userInfo.statsV2 || stats; region = u.region || region; } }
    Object.values(n).forEach(v => v && typeof v === 'object' && walk(v));
  })(root);
  return { user, stats, region };
}
const num = v => (v == null ? null : Number(v));

export default async function handler(req, res) {
  if (!(await requireUser(req, res))) return;
  const u = clean(req.query?.u);
  if (!/^[A-Za-z0-9_.]{2,40}$/.test(u)) return fail(res, 400, 'Username TikTok tidak valid');
  try {
    const r = await tfetch(`https://www.tiktok.com/@${u}`, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml', 'accept-language': 'id-ID,id;q=0.9,en;q=0.8', referer: 'https://www.tiktok.com/' } });
    if (r.status === 404) return fail(res, 404, 'Akun tidak ditemukan');
    const html = await r.text();
    const raw = /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1] || /<script id="SIGI_STATE"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
    if (!raw) return fail(res, 502, 'TikTok memblokir permintaan server atau format halaman berubah.');
    let json; try { json = JSON.parse(raw); } catch { return fail(res, 502, 'Data TikTok tidak terbaca'); }
    const { user, stats, region } = findUser(json, u);
    if (!user) return fail(res, 404, 'Akun tidak ditemukan atau privat');
    send(res, 200, { ok: true, data: { username: user.uniqueId, nickname: user.nickname, bio: user.signature || '', verified: !!user.verified, private: !!user.privateAccount, region, avatar: user.avatarLarger || user.avatarMedium || user.avatarThumb || null, followers: num(stats?.followerCount), following: num(stats?.followingCount), likes: num(stats?.heartCount ?? stats?.heart), videos: num(stats?.videoCount), url: `https://www.tiktok.com/@${user.uniqueId}` } });
  } catch (e) { fail(res, 502, 'Gagal mengambil data: ' + e.message); }
}

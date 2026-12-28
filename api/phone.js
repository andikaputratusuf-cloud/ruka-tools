import { send, fail, UA, tfetch, requireUser } from './_util.js';

const strip = s => s.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

export default async function handler(req, res) {
  if (!(await requireUser(req, res))) return;
  const q = String(req.query?.q || '').trim().slice(0, 80);
  if (!q) return fail(res, 400, 'Parameter q wajib diisi');
  try {
    const page = await (await tfetch(`https://carisinyal.com/?s=${encodeURIComponent(q)}`, { headers: { 'user-agent': UA } })).text();
    // hasil pencarian: <a class="oxy-post-title" href="...">Judul</a> + meta tipe
    const attr = (tag, n) => (new RegExp(`${n}="([^"]*)"`).exec(tag) || [])[1];
    const items = [...page.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].filter(m => /oxy-post-title/.test(attr(m[1], 'class') || '') && attr(m[1], 'href')).map(m => ({ url: attr(m[1], 'href'), title: strip(m[2]) }));
    if (!items.length) return fail(res, 404, 'Ponsel tidak ditemukan.');
    const pick = items.find(i => /spesifikasi|harga/i.test(i.title)) || items[0];
    const html = await (await tfetch(pick.url, { headers: { 'user-agent': UA } })).text();
    const specs = {};
    for (const m of html.matchAll(/<tr[^>]*class="[^"]*box-baris[^"]*"[^>]*>([\s\S]*?)<\/tr>/g)) {
      const k = /<td[^>]*kolom-satu[^>]*>([\s\S]*?)<\/td>/.exec(m[1]); const v = /<td[^>]*kolom-dua[^>]*>([\s\S]*?)<\/td>/.exec(m[1]);
      if (k && v) { const key = strip(k[1]), val = strip(v[1]); if (key && val && !(key in specs)) specs[key] = val; }
    }
    const meta = n => (new RegExp(`<meta[^>]+(?:property|name)="${n}"[^>]+content="([^"]*)"`, 'i').exec(html) || [])[1] || '';
    const title = strip((/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html) || [])[1] || pick.title);
    if (!Object.keys(specs).length) return fail(res, 502, 'Format halaman sumber berubah, spesifikasi tidak terbaca.');
    send(res, 200, { ok: true, data: { title, image: meta('og:image'), description: strip(meta('description')), specs } });
  } catch (e) { fail(res, 502, 'Gagal mengambil data: ' + e.message); }
}

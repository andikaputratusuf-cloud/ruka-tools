import { send, fail, readJson, UA, tfetch, requireUser } from './_util.js';

export const config = { api: { bodyParser: { sizeLimit: '4mb' } } };

export default async function handler(req, res) {
  if (!(await requireUser(req, res))) return;
  if (req.method !== 'POST') return fail(res, 405, 'Gunakan POST');
  const { image } = await readJson(req);
  if (typeof image !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(image)) return fail(res, 400, 'Gambar tidak valid');
  try {
    const r = await tfetch('https://background-remover.com/removeImageBackground', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': UA, referer: 'https://background-remover.com/upload', origin: 'https://background-remover.com', accept: '*/*' },
      body: JSON.stringify({ encodedImage: image, title: 'image.jpg', mimeType: 'image/jpeg' }),
    }, 55000);
    if (!r.ok) return fail(res, 502, `Layanan penghapus background menolak (HTTP ${r.status})`);
    const ct = r.headers.get('content-type') || '';
    if (ct.startsWith('image/')) { const b = Buffer.from(await r.arrayBuffer()); return send(res, 200, { ok: true, image: `data:${ct};base64,${b.toString('base64')}` }); }
    const j = await r.json().catch(() => null);
    const pick = j && (j.image || j.result || j.data || j.url || j.output);
    if (typeof pick === 'string') return send(res, 200, { ok: true, image: pick.startsWith('http') || pick.startsWith('data:') ? pick : `data:image/png;base64,${pick}` });
    fail(res, 502, 'Respons layanan tidak dikenali');
  } catch (e) { fail(res, 502, 'Gagal memproses: ' + e.message); }
}

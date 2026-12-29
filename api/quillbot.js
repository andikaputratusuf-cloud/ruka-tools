import { createHash, randomBytes } from 'node:crypto';
import { send, fail, readJson, requireUser, tfetch } from './_util.js';

export const config = { maxDuration: 60 };
const BASE = 'https://quillbot.com';
const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36';
const hex = n => randomBytes(n).toString('hex');
const uuid = () => { const b = randomBytes(16); b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80; const h = b.toString('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
// Identitas perangkat dibuat konsisten per percakapan agar obrolan lanjutan diterima sebagai perangkat yang sama.
const seed = (cid, k) => createHash('sha256').update(cid + ':' + k).digest('hex');
const fmtUuid = h => `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;

// Ambil teks balasan dari aliran SSE: mendukung baris "data: {...}" maupun JSON polos, dan beberapa bentuk field.
function parseStream(text) {
  let out = '';
  for (const raw of text.split(/\r?\n/)) {
    let l = raw.trim(); if (!l) continue;
    if (l.startsWith('data:')) l = l.slice(5).trim();
    if (!l.startsWith('{')) continue;
    let j; try { j = JSON.parse(l); } catch { continue; }
    if (j.type && j.type !== 'content') continue;
    const piece = typeof j.content === 'string' ? j.content : typeof j.delta === 'string' ? j.delta : typeof j.text === 'string' ? j.text : '';
    out += piece;
  }
  return out;
}

async function ask(cid, prompt) {
  const cookie = [`qbDeviceId=${fmtUuid(seed(cid, 'dev'))}`, `ajs_anonymous_id=${fmtUuid(seed(cid, 'anon'))}`, `anonID=${seed(cid, 'a').slice(0, 16)}`, 'authenticated=false', 'premium=false', 'acceptedPremiumModesTnc=false', `qdid=${seed(cid, 'q').slice(0, 32)}`].join('; ');
  const r = await tfetch(`${BASE}/api/ai-chat/chat/conversation/${cid}`, {
    method: 'POST',
    headers: { cookie, 'platform-type': 'webapp', 'qb-product': 'AI-CHAT', useridtoken: 'empty-token', 'sentry-trace': `${hex(16)}-${hex(8)}-0`, 'user-agent': UA, accept: 'text/event-stream', 'webapp-version': '42.51.6', 'content-type': 'application/json', origin: BASE, referer: `${BASE}/ai-chat/c/${cid}`, 'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7' },
    body: JSON.stringify({ message: { content: `${prompt}\n\n` }, context: { editorContext: '', selectionContext: '', userDialect: 'en-us', apiVersion: 2 }, origin: { name: 'ai-chat.chat', url: BASE } }),
  }, 52000);
  const text = await r.text();
  return { status: r.status, out: parseStream(text).trim() };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'Gunakan POST');
  if (!(await requireUser(req, res, { limit: 15 }))) return;
  const { prompt, conversationId } = await readJson(req);
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 3000) return fail(res, 400, 'Pesan kosong atau terlalu panjang (maks 3000 karakter).');
  const given = /^[0-9a-f-]{36}$/i.test(conversationId || '') ? conversationId : null;
  let cid = given || uuid(); let renewed = false;
  try {
    let r = await ask(cid, prompt.trim());
    if (!r.out && given) { cid = uuid(); renewed = true; r = await ask(cid, prompt.trim()); } // percakapan lama ditolak → mulai baru otomatis
    if (!r.out) {
      const why = r.status === 429 ? 'QuillBot membatasi permintaan (terlalu sering), tunggu beberapa menit.' : r.status === 403 ? 'QuillBot menolak server ini (HTTP 403). Kemungkinan IP Vercel diblokir.' : `QuillBot tidak membalas (HTTP ${r.status}). Batas sesi anonim mungkin tercapai, coba lagi nanti.`;
      return fail(res, 502, why);
    }
    send(res, 200, { ok: true, reply: r.out, conversationId: cid, renewed });
  } catch (e) { fail(res, 502, e.name === 'AbortError' ? 'Waktu habis, AI terlalu lama membalas. Coba pesan yang lebih pendek.' : 'Gagal menghubungi QuillBot: ' + e.message); }
}

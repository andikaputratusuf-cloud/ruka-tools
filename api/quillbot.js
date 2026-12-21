import { randomUUID, randomBytes } from 'node:crypto';
import { send, fail, readJson, requireUser, tfetch } from './_util.js';

export const config = { maxDuration: 60 };
const BASE = 'https://quillbot.com';
const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36';
const hex = n => randomBytes(n).toString('hex');

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'Gunakan POST');
  if (!(await requireUser(req, res, { limit: 12 }))) return;
  const { prompt, conversationId } = await readJson(req);
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000) return fail(res, 400, 'Pesan kosong atau terlalu panjang (maks 2000)');
  const cid = /^[0-9a-f-]{36}$/i.test(conversationId || '') ? conversationId : randomUUID();
  const cookie = [`qbDeviceId=${randomUUID()}`, `ajs_anonymous_id=${randomUUID()}`, `anonID=${hex(8)}`, 'authenticated=false', 'premium=false', 'acceptedPremiumModesTnc=false', `qdid=${hex(16)}`].join('; ');
  const trace = hex(16), span = hex(8);
  try {
    const r = await tfetch(`${BASE}/api/ai-chat/chat/conversation/${cid}`, {
      method: 'POST',
      headers: { cookie, 'platform-type': 'webapp', 'qb-product': 'AI-CHAT', useridtoken: 'empty-token', 'sentry-trace': `${trace}-${span}-0`, 'user-agent': UA, accept: 'text/event-stream', 'webapp-version': '42.51.6', 'content-type': 'application/json', origin: BASE, referer: `${BASE}/ai-chat/c/${cid}`, 'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7' },
      body: JSON.stringify({ message: { content: `${prompt.trim()}\n\n` }, context: { editorContext: '', selectionContext: '', userDialect: 'en-us', apiVersion: 2 }, origin: { name: 'ai-chat.chat', url: BASE } }),
    }, 55000);
    const text = await r.text(); let out = '';
    for (const line of text.split(/\r?\n/)) { const l = line.trim(); if (!l.startsWith('{')) continue; try { const j = JSON.parse(l); if (j.type === 'content' && typeof j.content === 'string') out += j.content; } catch { /* abaikan */ } }
    if (!r.ok || !out.trim()) return fail(res, 502, `QuillBot tidak membalas (HTTP ${r.status}). Batas sesi anonim mungkin tercapai.`);
    send(res, 200, { ok: true, reply: out.trim(), conversationId: cid });
  } catch (e) { fail(res, 502, e.name === 'AbortError' ? 'Waktu habis' : e.message); }
}

// Global chat realtime (Supabase Realtime + Postgres). Gambar lewat Cloudinary.
import { $, esc, toast, fileToImg, canvasBlob, devBadges } from './ui.js';
import { icon } from './icons.js';
import { auth } from './auth.js';
import { uploadImage } from './cloud.js';

const okImg = u => /^https:\/\/res\.cloudinary\.com\//.test(u || '') ? u : '';

export function mountChatRoom(onLeave) {
  const sb = auth.client, me = auth.user;
  const scr = document.createElement('div'); scr.id = 'chat-screen';
  scr.innerHTML = `<div class="sun"></div><div class="cloud"></div><div class="chk"></div><div class="hill"></div>
  <div class="chat-top"><a class="ibtn yellow" href="#/chat" aria-label="Kembali" style="border-radius:50%">${icon('back')}</a><span class="ibtn yellow">${icon('globe')}</span><div><h3>GLOBAL CHAT</h3><span class="online"><i></i><b id="onl">1 online</b></span></div></div>
  <div class="msgs" id="msgs" aria-live="polite"></div>
  <form class="chat-in" id="cf"><button class="ibtn yellow" type="button" id="att" aria-label="Kirim gambar">${icon('plus')}</button><input type="text" id="ci" placeholder="Ketik pesan…" maxlength="500" autocomplete="off"><button class="ibtn yellow" type="submit" aria-label="Kirim">${icon('send')}</button><input type="file" id="cfile" accept="image/*" hidden></form>`;
  document.body.append(scr);
  const box = $('#msgs', scr); let list = []; const seen = new Set();
  const draw = () => {
    box.innerHTML = list.length ? list.map(m => `<div class="msg ${m.user_id === me.id ? 'me' : ''}"><small>${esc(m.username || '?')}${devBadges(m.is_dev)} · ${new Date(m.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</small>${esc(m.text || '')}${okImg(m.image_url) ? `<img src="${esc(okImg(m.image_url))}" alt="gambar" loading="lazy">` : ''}</div>`).join('') : '<p class="chat-empty">Belum ada pesan. Mulai obrolan! 👋</p>';
    box.scrollTop = box.scrollHeight;
  };
  const add = m => { if (seen.has(m.id)) return; seen.add(m.id); list.push(m); list = list.slice(-100); };
  box.innerHTML = '<p class="chat-empty">Memuat pesan…</p>';
  const load = async () => { const q = c => sb.from('messages').select(c).order('created_at', { ascending: false }).limit(60); let r = await q('id,user_id,username,is_dev,text,image_url,created_at'); if (r.error) r = await q('id,user_id,username,text,image_url,created_at'); return r; };
  load().then(({ data, error }) => {
    if (error) { box.innerHTML = `<p class="chat-empty">Gagal memuat chat. Pastikan skema Supabase sudah dijalankan.<br>${esc(error.message)}</p>`; return; }
    (data || []).reverse().forEach(add); draw();
  });
  const ch = sb.channel('global-chat', { config: { presence: { key: me.id } } });
  onLeave(() => { scr.remove(); sb.removeChannel(ch); });
  ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, p => { add(p.new); draw(); })
    .on('presence', { event: 'sync' }, () => { const o = $('#onl', scr); if (o) o.textContent = Object.keys(ch.presenceState()).length + ' online'; })
    .subscribe(st => { if (st === 'SUBSCRIBED') ch.track({ at: Date.now() }); });

  let sending = false;
  const send = async row => {
    if (sending) return; sending = true;
    const { error } = await sb.from('messages').insert(row);
    sending = false; if (error) toast(/cepat/i.test(error.message) ? 'Terlalu cepat, tunggu sebentar' : 'Gagal mengirim: ' + error.message);
  };
  $('#cf', scr).onsubmit = async e => { e.preventDefault(); const i = $('#ci', scr); const text = i.value.trim(); if (!text) return; i.value = ''; await send({ text }); };
  $('#att', scr).onclick = () => $('#cfile', scr).click();
  $('#cfile', scr).onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    toast('Mengunggah gambar…');
    try {
      const img = await fileToImg(f); const s = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = await canvasBlob(c, 'image/jpeg', .85);
      const url = await uploadImage(new File([blob], 'chat.jpg', { type: 'image/jpeg' }));
      await send({ image_url: url });
    } catch (x) { toast(x.message); }
  };
}

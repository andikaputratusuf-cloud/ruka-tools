// Tools utilitas, gambar, info, dan downloader (sebagian lewat /api Vercel).
import { $, $$, esc, store, toast, copyText, download, canvasBlob, fileToImg, dropzone, status, fmtBytes, api } from './ui.js';
import { icon } from './icons.js';
import { cloudButton } from './cloud.js';

const seg = (options, value, onChange) => {
  const d = document.createElement('div'); d.className = 'seg';
  d.innerHTML = options.map(([v, l]) => `<button type="button" data-v="${v}" class="${v == value ? 'on' : ''}">${esc(l)}</button>`).join('');
  d.onclick = e => { const b = e.target.closest('button'); if (!b) return; $$('button', d).forEach(x => x.classList.toggle('on', x === b)); onChange(b.dataset.v); };
  return d;
};
const safeUrl = u => { try { const p = new URL(u); return /^https?:$/.test(p.protocol) ? p.href : '#'; } catch { return '#'; } };

/* ================= Cek Ukuran / Resolusi ================= */
function mountImgSize(el) {
  el.innerHTML = '<div data-d></div><div class="out" hidden></div>';
  $('[data-d]', el).append(dropzone({ onFile: async f => {
    const o = $('.out', el);
    try {
      const img = await fileToImg(f); const g = (a, b) => b ? g(b, a % b) : a; const d = g(img.naturalWidth, img.naturalHeight);
      o.hidden = false;
      o.innerHTML = `<img class="preview checker" alt="pratinjau" src="${img.src}" style="max-height:240px"><div style="height:16px"></div><div class="kv">
      <div>Nama</div><div>${esc(f.name)}</div><div>Resolusi</div><div>${img.naturalWidth} × ${img.naturalHeight} px</div>
      <div>Megapiksel</div><div>${(img.naturalWidth * img.naturalHeight / 1e6).toFixed(2)} MP</div>
      <div>Rasio</div><div>${img.naturalWidth / d}:${img.naturalHeight / d}</div><div>Ukuran file</div><div>${fmtBytes(f.size)}</div><div>Tipe</div><div>${esc(f.type || '-')}</div></div>`;
    } catch (e) { o.hidden = false; o.innerHTML = `<div class="status err">${esc(e.message)}</div>`; }
  } }));
}

/* ================= Convert Format ================= */
function mountConvert(el) {
  let img, src, fmt = 'image/png';
  el.innerHTML = `<div data-d></div><div class="out" hidden><span class="lbl">Format tujuan</span><div data-f></div>
  <label class="lbl">Kualitas (JPG/WEBP): <b id="qv">92</b>%</label><input type="range" id="q" min="30" max="100" value="92" style="width:100%">
  <div class="actions"><button class="btn" id="go">${icon('refresh')} Convert &amp; Unduh</button></div><div class="status" hidden></div></div>`;
  const out = $('.out', el), stt = $('.status', el);
  $('[data-f]', el).append(seg([['image/png', 'PNG'], ['image/jpeg', 'JPG'], ['image/webp', 'WEBP']], fmt, v => fmt = v));
  $('#q', el).oninput = e => $('#qv', el).textContent = e.target.value;
  $('[data-d]', el).append(dropzone({ hint: 'JPG · PNG · WEBP · GIF · BMP · SVG', onFile: async f => { src = f; img = await fileToImg(f); out.hidden = false; status(stt, `${esc(f.name)} — ${img.naturalWidth}×${img.naturalHeight}`); } }));
  $('#go', el).onclick = async () => {
    if (!img) return;
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d');
    if (fmt === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
    x.drawImage(img, 0, 0);
    const b = await canvasBlob(c, fmt, $('#q', el).value / 100);
    if (!b || b.type !== fmt) return status(stt, 'Browser tidak mendukung format ini.', 'err');
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[fmt];
    download(b, src.name.replace(/\.[^.]+$/, '') + '.' + ext); status(stt, `Selesai: ${fmtBytes(src.size)} → ${fmtBytes(b.size)}`, 'ok');
    if (!$('.cvcloud', el)) { const h = document.createElement('div'); h.className = 'actions cvcloud'; stt.after(h); }
    $('.cvcloud', el).innerHTML = ''; cloudButton($('.cvcloud', el), async () => b, 'convert');
  };
}

/* ================= Kompres Gambar ================= */
function mountCompress(el) {
  let img, src;
  el.innerHTML = `<div data-d></div><div class="out" hidden><label class="lbl">Kualitas: <b id="qv">70</b>%</label><input type="range" id="q" min="10" max="95" value="70" style="width:100%">
  <label class="lbl">Lebar maksimum (px): <b id="wv">1600</b></label><input type="range" id="w" min="200" max="4000" step="100" value="1600" style="width:100%">
  <div class="actions"><button class="btn" id="go">${icon('shrink')} Kompres</button></div><div class="status" hidden></div><div id="res"></div></div>`;
  const stt = $('.status', el);
  $('#q', el).oninput = e => $('#qv', el).textContent = e.target.value; $('#w', el).oninput = e => $('#wv', el).textContent = e.target.value;
  $('[data-d]', el).append(dropzone({ onFile: async f => { src = f; img = await fileToImg(f); $('.out', el).hidden = false; status(stt, `${esc(f.name)} — ${fmtBytes(f.size)} (${img.naturalWidth}×${img.naturalHeight})`); } }));
  $('#go', el).onclick = async () => {
    if (!img) return; const maxW = +$('#w', el).value; const s = Math.min(1, maxW / img.naturalWidth);
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const b = await canvasBlob(c, 'image/jpeg', $('#q', el).value / 100);
    const pct = Math.round((1 - b.size / src.size) * 100);
    status(stt, `${fmtBytes(src.size)} → <b>${fmtBytes(b.size)}</b> (${pct >= 0 ? 'hemat ' + pct : 'naik ' + -pct}%) · ${c.width}×${c.height}`, pct >= 0 ? 'ok' : '');
    const url = URL.createObjectURL(b); $('#res', el).innerHTML = `<img class="preview" src="${url}" style="margin-top:16px;max-height:260px" alt="hasil"><div class="actions"><button class="btn purple" id="dl">${icon('download')} Unduh JPG</button></div>`;
    $('#dl', el).onclick = () => download(b, src.name.replace(/\.[^.]+$/, '') + '-kompres.jpg');
    cloudButton($('#res .actions', el), async () => b, 'kompres');
  };
}

/* ================= Base64 ================= */
const b64enc = s => { const b = new TextEncoder().encode(s); let t = ''; b.forEach(x => t += String.fromCharCode(x)); return btoa(t); };
const b64dec = s => { const t = atob(s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')); return new TextDecoder().decode(Uint8Array.from(t, c => c.charCodeAt(0))); };
function mountB64(el) {
  el.innerHTML = `<label class="lbl">Input</label><textarea class="ta" id="i" placeholder="Ketik teks atau tempel Base64..."></textarea>
  <div class="actions"><button class="btn" id="e">${icon('code')} Encode</button><button class="btn cyan" id="d">${icon('text')} Decode</button><button class="btn white" id="sw">${icon('swap')} Tukar</button></div>
  <label class="lbl">Hasil</label><textarea class="ta" id="o" readonly></textarea><div class="actions"><button class="btn purple" id="cp">${icon('copy')} Salin</button></div><div class="status" hidden></div>`;
  const stt = $('.status', el), i = $('#i', el), o = $('#o', el);
  $('#e', el).onclick = () => { try { o.value = b64enc(i.value); status(stt, ''); } catch (e) { status(stt, esc(e.message), 'err'); } };
  $('#d', el).onclick = () => { try { o.value = b64dec(i.value); status(stt, ''); } catch { status(stt, 'Input bukan Base64 yang valid.', 'err'); } };
  $('#sw', el).onclick = () => { [i.value, o.value] = [o.value, i.value]; };
  $('#cp', el).onclick = () => o.value && copyText(o.value);
}

/* ================= Screenshot Web (Microlink) ================= */
function mountSSWeb(el) {
  let dev = 'ponsel';
  const V = { desktop: [1366, 768, false], tablet: [768, 1024, true], ponsel: [390, 844, true] };
  el.innerHTML = `<label class="lbl">URL website</label><input class="in" id="u" type="url" inputmode="url" placeholder="https://contoh.com"><span class="lbl">Perangkat</span><div data-v></div>
  <label class="lbl"><input type="checkbox" id="fp"> Halaman penuh</label>
  <div class="actions"><button class="btn" id="go">${icon('camera')} Ambil Screenshot</button></div><div class="status" hidden></div><div id="res"></div>`;
  $('[data-v]', el).append(seg([['ponsel', 'Ponsel'], ['tablet', 'Tablet'], ['desktop', 'Desktop']], dev, v => dev = v));
  const stt = $('.status', el);
  $('#go', el).onclick = async () => {
    let u = $('#u', el).value.trim(); if (!u) return toast('Isi URL dulu'); if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    try { new URL(u); } catch { return status(stt, 'URL tidak valid.', 'err'); }
    const [w, h, m] = V[dev]; status(stt, '<span class="spin"></span> Mengambil screenshot (bisa 10–30 detik)...');
    const q = new URLSearchParams({ url: u, screenshot: 'true', meta: 'false', embed: 'screenshot.url', 'viewport.width': w, 'viewport.height': h, 'viewport.isMobile': m, fullPage: $('#fp', el).checked, type: 'png' });
    try {
      const r = await fetch('https://api.microlink.io/?' + q); const j = await r.json();
      const url = j?.data?.screenshot?.url; if (j.status !== 'success' || !url) throw new Error(j.message || 'Gagal mengambil screenshot');
      status(stt, 'Selesai.', 'ok');
      $('#res', el).innerHTML = `<img class="preview" src="${esc(url)}" alt="screenshot" style="margin-top:16px"><div class="actions"><a class="btn purple" href="${esc(safeUrl(url))}" target="_blank" rel="noopener">${icon('download')} Buka / Unduh</a></div>`;
    } catch (e) { status(stt, esc(e.message), 'err'); }
  };
}

/* ================= GitHub Search ================= */
function mountGithub(el) {
  el.innerHTML = `<label class="lbl">Cari repository</label><input class="in" id="q" placeholder="mis. discord bot" value="Claude code">
  <div class="actions"><button class="btn" id="go">${icon('search')} Cari</button></div><div class="status" hidden></div><div class="res-list"></div>`;
  const stt = $('.status', el), list = $('.res-list', el);
  const run = async () => {
    const q = $('#q', el).value.trim(); if (!q) return;
    status(stt, '<span class="spin"></span> Mencari...'); list.innerHTML = '';
    try {
      const r = await fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=10`, { headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error(r.status === 403 ? 'Rate limit GitHub tercapai, coba lagi sebentar.' : 'GitHub error ' + r.status);
      const j = await r.json(); status(stt, `${j.total_count.toLocaleString('id-ID')} repo ditemukan, menampilkan 10 teratas.`, 'ok');
      list.innerHTML = j.items.map(x => `<a class="res" href="${esc(safeUrl(x.html_url))}" target="_blank" rel="noopener"><img src="${esc(x.owner.avatar_url)}" alt="" loading="lazy"><div><b>${esc(x.full_name)}</b><small>★ ${x.stargazers_count.toLocaleString('id-ID')} · ${esc(x.language || '—')}</small><small>${esc(x.description || '')}</small></div></a>`).join('');
    } catch (e) { status(stt, esc(e.message), 'err'); }
  };
  $('#go', el).onclick = run; $('#q', el).onkeydown = e => { if (e.key === 'Enter') run(); };
}

/* ================= Cari Musik (iTunes) ================= */
function mountMusic(el) {
  el.innerHTML = `<label class="lbl">Judul / artis / link Spotify</label><input class="in" id="q" placeholder="mis. Lathi Weird Genius atau https://open.spotify.com/track/…" value="Lathi Weird Genius">
  <div class="actions"><button class="btn" id="go">${icon('music')} Cari</button></div><div class="status" hidden></div><div class="res-list"></div>`;
  const stt = $('.status', el), list = $('.res-list', el);
  const run = async () => {
    const q = $('#q', el).value.trim(); if (!q) return; status(stt, '<span class="spin"></span> Mencari...'); list.innerHTML = '';
    try {
      if (/^https?:\/\/open\.spotify\.com\//i.test(q)) {
        const d = (await api('spotify', { query: { url: q } })).data; status(stt, `Info ${esc(d.type)} Spotify`, 'ok');
        list.innerHTML = `<a class="res" href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener"><img src="${esc(safeUrl(d.thumbnail || ''))}" alt=""><div><b>${esc(d.title)}</b><small>${esc(d.description || '')}</small><small>${esc(d.releaseDate || '')}</small></div></a>${d.previewAudio ? `<audio controls src="${esc(safeUrl(d.previewAudio))}" style="width:100%"></audio>` : ''}`;
        return;
      }
      const r = await fetch(`https://itunes.apple.com/search?${new URLSearchParams({ term: q, media: 'music', entity: 'song', limit: 10 })}`); const j = await r.json();
      if (!j.results?.length) return status(stt, `"${esc(q)}" tidak ditemukan.`, 'err');
      status(stt, `${j.results.length} lagu ditemukan.`, 'ok');
      list.innerHTML = j.results.map(x => `<div class="res"><img src="${esc((x.artworkUrl100 || '').replace('100x100', '300x300'))}" alt="" loading="lazy"><div><b>${esc(x.trackName)}</b><small>${esc(x.artistName)} · ${esc(x.collectionName || '')}</small>${x.previewUrl ? `<audio controls preload="none" src="${esc(safeUrl(x.previewUrl))}"></audio>` : ''}<small><a href="https://open.spotify.com/search/${encodeURIComponent(x.trackName + ' ' + x.artistName)}" target="_blank" rel="noopener">Cari di Spotify ↗</a></small></div></div>`).join('');
    } catch (e) { status(stt, 'Gagal mencari: ' + esc(e.message), 'err'); }
  };
  $('#go', el).onclick = run; $('#q', el).onkeydown = e => { if (e.key === 'Enter') run(); };
}

/* ================= Hapus Background (API) ================= */
function mountRemoveBg(el) {
  el.innerHTML = '<div data-d></div><div class="status" hidden></div><div id="res"></div>';
  const stt = $('.status', el);
  $('[data-d]', el).append(dropzone({ hint: 'JPG · PNG — maks. ±4MB (otomatis diperkecil)', onFile: async f => {
    try {
      status(stt, '<span class="spin"></span> Menghapus background...');
      const img = await fileToImg(f); const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', .9);
      const j = await api('removebg', { method: 'POST', body: { image: data } });
      status(stt, 'Selesai.', 'ok');
      $('#res', el).innerHTML = `<img class="preview checker" src="${esc(j.image)}" alt="hasil" style="margin-top:16px"><div class="actions"><button class="btn purple" id="dl">${icon('download')} Unduh PNG</button></div>`;
      const getB = async () => (await fetch(j.image)).blob();
      $('#dl', el).onclick = async () => download(await getB(), 'no-bg-' + Date.now() + '.png');
      cloudButton($('#res .actions', el), getB, 'no-bg');
    } catch (e) { status(stt, esc(e.message), 'err'); }
  } }));
}

/* ================= Spek HP (API) ================= */
function mountPhone(el) {
  el.innerHTML = `<label class="lbl">Nama ponsel</label><input class="in" id="q" placeholder="mis. oppo a3s" value="oppo a3s">
  <div class="actions"><button class="btn" id="go">${icon('phone')} Cari Spesifikasi</button></div><div class="status" hidden></div><div id="res"></div>`;
  const stt = $('.status', el);
  const run = async () => {
    const q = $('#q', el).value.trim(); if (!q) return; status(stt, '<span class="spin"></span> Mencari...'); $('#res', el).innerHTML = '';
    try {
      const j = await api('phone', { query: { q } }); const d = j.data; status(stt, '');
      const rows = Object.entries(d.specs || {}).map(([k, v]) => `<div>${esc(k)}</div><div>${esc(v)}</div>`).join('');
      $('#res', el).innerHTML = `<h3 style="margin:18px 0 10px">${esc(d.title)}</h3>${d.image ? `<img class="preview" src="${esc(safeUrl(d.image))}" alt="" style="max-height:220px;margin-bottom:14px">` : ''}<p style="font-size:14px">${esc(d.description)}</p><div class="kv">${rows}</div>`;
    } catch (e) { status(stt, esc(e.message), 'err'); }
  };
  $('#go', el).onclick = run; $('#q', el).onkeydown = e => { if (e.key === 'Enter') run(); };
}

/* ================= YouTube Downloader (API: YouTubeUltra → cadangan siputzx) ================= */
function mountYtdl(el) {
  let type = 'audio', ql = '720';
  el.innerHTML = `<label class="lbl">Link YouTube</label><input class="in" id="u" type="url" placeholder="https://youtu.be/...">
  <span class="lbl">Format</span><div data-t></div><div id="qw" hidden><span class="lbl">Kualitas video</span><div data-q></div></div>
  <div class="actions"><button class="btn" id="go">${icon('download')} Proses</button></div><div class="status" hidden></div><div id="res"></div>
  <p class="status" style="margin-top:18px">Gunakan hanya untuk konten milikmu atau yang boleh diunduh. Proses bisa memakan waktu hingga ±1 menit. Jika server utama gagal, otomatis dicoba server cadangan.</p>`;
  $('[data-t]', el).append(seg([['audio', 'MP3 / Audio'], ['merge', 'Video MP4']], type, v => { type = v; $('#qw', el).hidden = v === 'audio'; }));
  $('[data-q]', el).append(seg([['360', '360p'], ['480', '480p'], ['720', '720p'], ['1080', '1080p']], ql, v => ql = v));
  const stt = $('.status', el);
  $('#go', el).onclick = async () => {
    const url = $('#u', el).value.trim(); if (!/^https?:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(url)) return status(stt, 'Masukkan link YouTube yang valid.', 'err');
    const btn = $('#go', el); btn.disabled = true; status(stt, '<span class="spin"></span> Memproses, mohon tunggu...'); $('#res', el).innerHTML = '';
    const done = (href, title, note) => { status(stt, 'Siap diunduh.', 'ok'); $('#res', el).innerHTML = `${title ? `<p style="margin:14px 0 0;font-weight:700">${esc(title)}</p>` : ''}${note ? `<small class="status">${esc(note)}</small>` : ''}<div class="actions"><a class="btn purple" href="${esc(safeUrl(href))}" target="_blank" rel="noopener">${icon('download')} Unduh ${type === 'audio' ? 'Audio' : 'Video'}</a></div>`; };
    try {
      let err1 = '';
      try {
        const d = (await api('hub', { query: { a: 'yt_dl', url, format: type === 'audio' ? 'mp3' : 'mp4', quality: type === 'audio' ? 'best' : ql } })).data;
        return done(d.url, d.title, [d.channel, d.quality && d.quality + (/^\d+$/.test(d.quality) ? 'p' : ''), d.ext && d.ext.toUpperCase()].filter(Boolean).join(' · '));
      } catch (e) { err1 = e.message; }
      try { const j = await api('ytdl', { method: 'POST', body: { url, type } }); return done(j.url, '', 'Server cadangan'); }
      catch (e2) { status(stt, esc(`Server utama: ${err1} — Cadangan: ${e2.message}`), 'err'); }
    } finally { btn.disabled = false; }
  };
}

/* ================= Cari Link AM (Preset Finder TikTok → cadangan amfinder) ================= */
function mountAM(el) {
  el.innerHTML = `<label class="lbl">Link video TikTok / kata kunci</label><input class="in" id="u" placeholder="https://vt.tiktok.com/... atau kata kunci">
  <div class="actions"><button class="btn" id="go">${icon('search')} Cari Link AM</button></div><div class="status" hidden></div><div id="res"></div>
  <p class="status" style="margin-top:14px">Link video: memindai deskripsi, bio, komentar &amp; balasan untuk link preset (±30–60 detik). Kata kunci: memakai server pencari.</p>`;
  const stt = $('.status', el);
  const raw = j => { $('#res', el).innerHTML = `<pre class="code">${esc(JSON.stringify(j, null, 2))}</pre><div class="actions"><button class="btn purple" id="cp">${icon('copy')} Salin JSON</button></div>`; $('#cp', el).onclick = () => copyText(JSON.stringify(j, null, 2)); };
  const badge = t => t === '5mb' ? 'AM 5MB' : t === 'xml' ? 'XML' : 'LINK';
  $('#go', el).onclick = async () => {
    const v = $('#u', el).value.trim(); if (!v) return toast('Isi link atau kata kunci dulu');
    const btn = $('#go', el); btn.disabled = true; status(stt, '<span class="spin"></span> Mencari (bisa sampai 1–2 menit)...'); $('#res', el).innerHTML = '';
    try {
      if (/^https?:\/\//i.test(v)) {
        try {
          const d = (await api('hub', { query: { a: 'preset', url: v } })).data;
          status(stt, d.presets.length ? `${d.presets.length} link ditemukan (${d.scanned.comments} komentar, ${d.scanned.replies} balasan dipindai, ${(d.ms / 1000).toFixed(0)} dtk).` : `Tidak ada link preset (${d.scanned.comments} komentar dipindai).`, d.presets.length ? 'ok' : 'err');
          $('#res', el).innerHTML = `<p style="margin:14px 0 0;font-weight:700">@${esc(d.author.id)} — ${esc((d.video.desc || '').slice(0, 90))}</p><div class="res-list">${d.presets.map(p => `<a class="res" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener"><div><b>${esc(p.title)}</b><small>[${badge(p.type)}] ${esc(p.source)}${p.by ? ' · ' + esc(p.by) : ''}${p.byAuthor ? ' · pembuat' : ''}${p.pinned ? ' · disematkan' : ''}</small><small>${esc(p.url)}</small></div></a>`).join('')}</div>`;
          return;
        } catch (e1) {
          status(stt, '<span class="spin"></span> Server utama gagal (' + esc(e1.message) + '). Mencoba server cadangan...');
        }
      }
      const j = await api('amfinder', { query: /^https?:\/\//i.test(v) ? { url: v } : { q: v } });
      status(stt, 'Selesai (server cadangan).', 'ok'); raw(j.result);
    } catch (e) { status(stt, esc(e.message), 'err'); } finally { btn.disabled = false; }
  };
}

/* ================= Shazam: cari lagu + lirik (API) ================= */
function mountShazam(el) {
  el.innerHTML = `<label class="lbl">Judul / artis</label><input class="in" id="q" placeholder="mis. bye altare" value="bye altare">
  <div class="actions"><button class="btn" id="go">${icon('music')} Cari</button></div><div class="status" hidden></div><div class="res-list"></div><div id="det"></div>`;
  const stt = $('.status', el), list = $('.res-list', el), det = $('#det', el);
  const run = async () => {
    const q = $('#q', el).value.trim(); if (!q) return; status(stt, '<span class="spin"></span> Mencari...'); list.innerHTML = ''; det.innerHTML = '';
    try {
      const j = await api('shazam', { query: { q } }); if (!j.data.length) return status(stt, 'Tidak ditemukan.', 'err');
      status(stt, `${j.data.length} lagu. Ketuk untuk lirik.`, 'ok');
      list.innerHTML = j.data.map(x => `<button type="button" class="res" data-id="${esc(x.id)}" data-slug="${esc(x.slug)}" style="text-align:left;width:100%;cursor:pointer"><img src="${esc(safeUrl(x.artwork || ''))}" alt="" loading="lazy"><div><b>${esc(x.title)}</b><small>${esc(x.artist)} · ${esc(x.album || '')}</small><small>${esc(x.genre || '')} ${x.duration ? '· ' + Math.floor(x.duration / 60) + ':' + String(x.duration % 60).padStart(2, '0') : ''}</small></div></button>`).join('');
      $$('.res', list).forEach(b => b.onclick = async () => {
        det.innerHTML = '<p class="status"><span class="spin"></span> Memuat detail…</p>';
        try { const d = (await api('shazam', { query: { id: b.dataset.id, slug: b.dataset.slug } })).data;
          det.innerHTML = `<h3 style="margin:18px 0 6px">${esc(d.title)}</h3><small>${esc(d.artist || '')}${d.releaseDate ? ' · ' + esc(d.releaseDate.slice(0, 10)) : ''}</small>${d.lyrics ? `<pre class="code" style="white-space:pre-wrap;color:#fff;background:#222;margin-top:12px">${esc(d.lyrics.join('\n'))}</pre><div class="actions"><button class="btn purple" id="cl">${icon('copy')} Salin Lirik</button></div>` : '<p class="status">Lirik tidak tersedia untuk lagu ini.</p>'}`;
          $('#cl', det)?.addEventListener('click', () => copyText(d.lyrics.join('\n')));
          det.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } catch (e) { det.innerHTML = `<p class="status err">${esc(e.message)}</p>`; }
      });
    } catch (e) { status(stt, esc(e.message), 'err'); }
  };
  $('#go', el).onclick = run; $('#q', el).onkeydown = e => { if (e.key === 'Enter') run(); };
}

/* ================= TikTok Stalker (API) ================= */
const nf = n => n == null ? '—' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n);
function mountTikTok(el) {
  el.innerHTML = `<label class="lbl">Username atau link profil</label><input class="in" id="q" placeholder="@username" autocapitalize="none">
  <div class="actions"><button class="btn" id="go">${icon('tiktok')} Cek Akun</button></div><div class="status" hidden></div><div id="res"></div>`;
  const stt = $('.status', el);
  const run = async () => {
    const u = $('#q', el).value.trim(); if (!u) return; status(stt, '<span class="spin"></span> Mengambil data...'); $('#res', el).innerHTML = '';
    try {
      const d = (await api('tiktok', { query: { u } })).data; status(stt, '');
      $('#res', el).innerHTML = `<div class="res" style="margin-top:16px">${d.avatar ? `<img src="${esc(safeUrl(d.avatar))}" alt="" referrerpolicy="no-referrer">` : ''}<div><b>${esc(d.nickname || d.username)} ${d.verified ? '✔️' : ''}</b><small>@${esc(d.username)}${d.region ? ' · ' + esc(d.region) : ''}${d.private ? ' · privat' : ''}</small></div></div>
      <div class="kv" style="margin-top:14px"><div>Pengikut</div><div>${nf(d.followers)}</div><div>Mengikuti</div><div>${nf(d.following)}</div><div>Suka</div><div>${nf(d.likes)}</div><div>Video</div><div>${nf(d.videos)}</div><div>Bio</div><div>${esc(d.bio || '—')}</div></div>
      <div class="actions"><a class="btn purple" href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener">${icon('link')} Buka Profil</a></div>`;
    } catch (e) { status(stt, esc(e.message), 'err'); }
  };
  $('#go', el).onclick = run; $('#q', el).onkeydown = e => { if (e.key === 'Enter') run(); };
}

/* ================= AI Chat (QuillBot) ================= */
const mdLite = t => {
  const blocks = []; let h = esc(t).replace(/```(?:[\w+-]*)\n?([\s\S]*?)```/g, (_, c) => { blocks.push(c.replace(/\n$/, '')); return `\u0000${blocks.length - 1}\u0000`; });
  h = h.replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm, '<b>$1</b>').replace(/^\s*[-*]\s+/gm, '• ').replace(/\n/g, '<br>');
  return h.replace(/\u0000(\d+)\u0000/g, (_, i) => `<pre class="code" style="margin:8px 0;white-space:pre-wrap">${blocks[i]}</pre>`);
};
const QB_MODES = [['chat', 'Bebas', ''], ['ringkas', 'Ringkas', 'Ringkas teks berikut dalam bahasa Indonesia:\n\n'], ['terjemah', 'Terjemah', 'Terjemahkan teks berikut ke bahasa Indonesia (jika sudah bahasa Indonesia, terjemahkan ke bahasa Inggris). Berikan hasil terjemahannya saja:\n\n'], ['grammar', 'Perbaiki', 'Perbaiki tata bahasa dan ejaan teks berikut tanpa mengubah maksudnya:\n\n'], ['parafrase', 'Parafrase', 'Parafrasekan teks berikut agar lebih natural dan enak dibaca:\n\n'], ['kode', 'Kode', 'Bantu pertanyaan pemrograman berikut dan sertakan contoh kode:\n\n']];
function mountQuill(el) {
  let cid = store.get('qbc', null), count = store.get('qbn', 0), mode = 'chat', hist = store.get('qbh', []); const MAX = 5;
  el.innerHTML = `<span class="lbl">Mode</span><div class="chips" id="modes" style="flex-wrap:wrap;gap:8px">${QB_MODES.map(([v, l]) => `<button type="button" class="chipb ${v === mode ? 'on' : ''}" data-m="${v}">${l}</button>`).join('')}</div>
  <div class="res-list" id="log" style="margin-top:16px"></div>
  <label class="lbl">Pesan</label><textarea class="ta" id="m" maxlength="3000" placeholder="Tanya apa saja… (Enter = baris baru, tombol Kirim untuk mengirim)"></textarea>
  <div class="actions"><button class="btn" id="go">${icon('send')} Kirim</button><button class="btn white" id="nw">${icon('refresh')} Obrolan Baru</button></div><div class="status" hidden></div>
  <p class="status" style="margin-top:14px">Sesi anonim QuillBot dibatasi ±${MAX} pesan per obrolan; setelah itu otomatis membuka obrolan baru (konteks sebelumnya tidak terbawa).</p>`;
  const stt = $('.status', el), log = $('#log', el), ta = $('#m', el);
  const save = () => { store.set('qbc', cid); store.set('qbn', count); store.set('qbh', hist.slice(-30)); };
  const add = (who, t, push = true) => {
    const d = document.createElement('div'); d.className = 'res'; d.style.cssText = `align-items:flex-start;flex-direction:column;gap:6px;background:${who === 'me' ? 'var(--lime)' : 'var(--surface)'};color:${who === 'me' ? '#111' : 'var(--text)'}`;
    d.innerHTML = `<small style="display:flex;justify-content:space-between;width:100%;margin:0"><span>${who === 'me' ? 'Kamu' : 'AI'}</span>${who === 'ai' ? `<button type="button" class="cpy" style="border:0;background:none;font:inherit;cursor:pointer;text-decoration:underline">salin</button>` : ''}</small><div style="width:100%;font-size:14px;line-height:1.5;overflow-wrap:anywhere">${who === 'ai' ? mdLite(t) : esc(t).replace(/\n/g, '<br>')}</div>`;
    $('.cpy', d)?.addEventListener('click', () => copyText(t)); log.append(d); d.scrollIntoView({ block: 'nearest' });
    if (push) { hist.push({ who, t }); save(); }
  };
  hist.forEach(m => add(m.who, m.t, false));
  $('#modes', el).onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; mode = b.dataset.m; $$('#modes .chipb', el).forEach(x => x.classList.toggle('on', x === b)); ta.focus(); };
  $('#nw', el).onclick = () => { cid = null; count = 0; hist = []; log.innerHTML = ''; save(); status(stt, ''); };
  $('#go', el).onclick = async () => {
    const m = ta.value.trim(); if (!m) return;
    if (count >= MAX) { cid = null; count = 0; add('ai', '— Obrolan baru dimulai (batas sesi anonim tercapai) —', false); }
    const btn = $('#go', el); btn.disabled = true; add('me', m); ta.value = ''; status(stt, '<span class="spin"></span> AI sedang menulis…');
    const pre = QB_MODES.find(x => x[0] === mode)[2];
    try {
      const j = await api('quillbot', { method: 'POST', body: { prompt: pre + m, conversationId: cid } });
      if (j.renewed) count = 0; cid = j.conversationId; count++; add('ai', j.reply); status(stt, '');
    } catch (e) { status(stt, esc(e.message) + ' <button type="button" class="chipb" id="rt">Coba lagi</button>', 'err'); $('#rt', el)?.addEventListener('click', () => { ta.value = m; $('#go', el).click(); }); }
    finally { btn.disabled = false; save(); }
  };
}

export const miscTools = [
  { id: 'am', name: 'Cari Link AM', desc: 'Temukan link Alight Motion dari video TikTok', cat: 'download', icon: 'search', hot: true, mount: mountAM, tag: 'Finder', api: true },
  { id: 'ytdl', name: 'YouTube Downloader', desc: 'Unduh audio MP3 atau video MP4 dari YouTube', cat: 'download', icon: 'youtube', hot: true, mount: mountYtdl, tag: 'Downloader', api: true },
  { id: 'removebg', name: 'Hapus Background', desc: 'Hilangkan latar gambar jadi PNG transparan', cat: 'gambar', icon: 'scissors', hot: true, mount: mountRemoveBg, tag: 'Image Tool', api: true },
  { id: 'imgsize', name: 'Cek Ukuran / Resolusi', desc: 'Lihat ukuran piksel JPG, JPEG, dan PNG', cat: 'gambar', icon: 'search', mount: mountImgSize, tag: 'Image Information' },
  { id: 'convert', name: 'Convert Format', desc: 'Ubah gambar ke PNG, JPG, atau WEBP', cat: 'gambar', icon: 'swap', mount: mountConvert, tag: 'Image Converter' },
  { id: 'compress', name: 'Kompres Gambar', desc: 'Perkecil ukuran file gambar tanpa upload', cat: 'gambar', icon: 'shrink', mount: mountCompress, tag: 'Image Tool' },
  { id: 'b64', name: 'Base64', desc: 'Encode / decode Base64', cat: 'utilitas', icon: 'code', hot: true, mount: mountB64, tag: 'Text Utility' },
  { id: 'ssweb', name: 'Screenshot Web', desc: 'Screenshot website: desktop, tablet, ponsel', cat: 'info', icon: 'camera', mount: mountSSWeb, tag: 'Web Tool' },
  { id: 'github', name: 'GitHub Search', desc: 'Cari repository GitHub berdasarkan bintang', cat: 'info', icon: 'github', mount: mountGithub, tag: 'Search' },
  { id: 'music', name: 'Cari Musik', desc: 'Cari lagu, cover, dan preview 30 detik', cat: 'info', icon: 'music', mount: mountMusic, tag: 'Music Search' },
  { id: 'shazam', name: 'Shazam Lirik', desc: 'Cari lagu dan tampilkan lirik lengkap', cat: 'info', icon: 'music', hot: true, mount: mountShazam, tag: 'Music Search', api: true },
  { id: 'tiktok', name: 'TikTok Stalker', desc: 'Lihat profil, pengikut, dan statistik akun TikTok', cat: 'info', icon: 'tiktok', mount: mountTikTok, tag: 'Social Info', api: true },
  { id: 'quillbot', name: 'AI Chat QuillBot', desc: 'Ngobrol dengan AI lewat QuillBot', cat: 'utilitas', icon: 'wand', hot: true, mount: mountQuill, tag: 'AI Chat', api: true },
  { id: 'phone', name: 'Spesifikasi HP', desc: 'Detail chipset, layar, kamera, baterai', cat: 'info', icon: 'phone', mount: mountPhone, tag: 'Phone Specs', api: true },
];
